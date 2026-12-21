"""AI lawyer API (AAP-46, AAP-79) and creating specialists (AAP-48).

POST /ask               question from the app, needs the user's Supabase token
POST /admin/specialists new specialist account, needs an admin's Supabase token
GET  /health            quick check that the process answers
GET  /warmup            loads the embedding model before a demo

Question and answer texts are never written to logs (threat I2): the only
log line per request is method, path, status and time.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from contextlib import asynccontextmanager
from dataclasses import replace
from functools import partial
from typing import Literal

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from app import admin, auth, llm, retrieval
from app.config import load_settings
from app.limits import RateLimiter
from app.prompts import PromptStore
from app.safety import needs_sos

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # python-dotenv is only needed for local runs
    pass

DISCLAIMER = "Не является юридической консультацией."
NOT_FOUND = (
    "В базе законов не нашлось статьи, которая отвечает на этот вопрос. "
    "Задайте его юристу в приложении."
)
MAX_BODY_BYTES = 16_384

log = logging.getLogger("aap.ai")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
# Both write a line with the address of Supabase or the LLM for every call.
for name in ("httpx", "httpcore"):
    logging.getLogger(name).setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = load_settings()
    app.state.settings = settings
    app.state.limiter = RateLimiter(settings.rate_limit, settings.rate_window_seconds)
    app.state.prompts = PromptStore()
    async with httpx.AsyncClient() as http:
        app.state.http = http
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def cors_origins(value: str) -> list[str]:
    """Origins from a comma-separated list such as ADMIN_WEB_ORIGINS."""
    return [o.strip().rstrip("/") for o in value.split(",") if o.strip()]


# Only the specialist web calls the service from a browser, for the admin
# screens. Without ADMIN_WEB_ORIGINS no browser page may call it.
if cors_origins(os.environ.get("ADMIN_WEB_ORIGINS", "")):
    app.add_middleware(CORSMiddleware,
                       allow_origins=cors_origins(os.environ["ADMIN_WEB_ORIGINS"]),
                       allow_methods=["POST"], allow_headers=["Authorization", "Content-Type"],
                       max_age=600)


class Question(BaseModel):
    question: str


class SpecialistIn(BaseModel):
    email: str
    display_name: str
    role: Literal["lawyer", "psychologist"]


def error(status: int, detail: str, headers: dict[str, str] | None = None,
          sos: bool | None = None) -> JSONResponse:
    body: dict[str, object] = {"detail": detail}
    if sos is not None:
        # Even when the lawyer is down, the app must still learn about danger.
        body["sos"] = sos
    return JSONResponse(body, status_code=status, headers=headers)


@app.middleware("http")
async def log_without_texts(request: Request, call_next):
    started = time.monotonic()
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
        response = error(413, "Вопрос слишком длинный.")
    else:
        response = await call_next(request)
    log.info("%s %s %s %dms", request.method, request.url.path, response.status_code,
             (time.monotonic() - started) * 1000)
    return response


@app.exception_handler(RequestValidationError)
async def invalid_body(request: Request, exc: RequestValidationError) -> JSONResponse:
    # The default handler echoes the input back; keep the reply short instead.
    if request.url.path.startswith("/admin/"):
        return error(422, "Нужен JSON вида {\"email\": \"...\", \"display_name\": \"...\", "
                          "\"role\": \"lawyer\" или \"psychologist\"}.")
    return error(422, "Нужен JSON вида {\"question\": \"...\"}.")


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/warmup")
async def warmup() -> dict[str, str]:
    await run_in_threadpool(retrieval.embed, "прогрев")
    return {"status": "ok"}


@app.post("/ask")
async def ask(body: Question, request: Request):
    state = request.app.state
    settings = state.settings
    deadline = time.monotonic() + settings.ask_timeout_seconds

    def time_left() -> float:
        return deadline - time.monotonic()

    try:
        token = auth.bearer_token(request.headers.get("authorization"))
        user_id = await asyncio.wait_for(
            auth.user_id_from_token(state.http, settings, token), time_left())
    except auth.AuthError:
        return error(401, "Нужен вход в приложение.")
    except (httpx.HTTPError, asyncio.TimeoutError):
        return error(503, "Не удалось проверить вход, попробуйте позже.")

    question = body.question.strip()
    if not question:
        return error(422, "Вопрос пустой.")
    sos = needs_sos(question)
    if len(question) > settings.max_question_chars:
        return error(413, f"Вопрос длиннее {settings.max_question_chars} символов.", sos=sos)

    wait = state.limiter.retry_after(user_id)
    if wait:
        return error(429, "Слишком много вопросов, попробуйте позже.",
                     {"Retry-After": str(wait)}, sos=sos)

    prompts = await state.prompts.get(state.http, settings)
    rewrite = partial(llm.rewrite_question, prompt=prompts.rewrite)
    try:
        articles = await asyncio.wait_for(
            retrieval.find_articles(state.http, settings, question, rewrite), time_left())
    except (httpx.HTTPError, asyncio.TimeoutError):
        return error(503, "База законов сейчас недоступна.", sos=sos)

    if not articles:
        answer = NOT_FOUND
    else:
        # The answer gets its usual time or, after a slow search, what is left.
        limited = replace(settings, llm_timeout_seconds=min(settings.llm_timeout_seconds, time_left()))
        try:
            answer = await llm.ask_llm(state.http, limited,
                                       llm.build_messages(question, articles, prompts.system))
        except llm.LlmBusy:
            # Not 429: that status means the user's own limit.
            return error(503, "AI-юрист сейчас перегружен, попробуйте через минуту.", sos=sos)
        except llm.LlmError:
            return error(503, "AI-юрист сейчас недоступен.", sos=sos)

    return {
        "answer": answer,
        "articles": [
            {"law_name": a.law_name, "article": a.article, "title": a.title,
             "url": a.law_url, "edition_date": a.edition_date}
            for a in articles
        ],
        "disclaimer": DISCLAIMER,
        "sos": sos,
    }


@app.post("/admin/specialists")
async def create_specialist(body: SpecialistIn, request: Request):
    """A specialist account with a temporary password, for an admin only."""
    state = request.app.state
    settings = state.settings
    try:
        token = auth.bearer_token(request.headers.get("authorization"))
        caller = await auth.user_id_from_token(state.http, settings, token)
        allowed = await admin.is_admin(state.http, settings, caller)
    except auth.AuthError:
        return error(401, "Нужен вход.")
    except httpx.HTTPError:
        return error(503, "Не удалось проверить вход, попробуйте позже.")
    if not allowed:
        return error(403, "Создавать специалистов может только администратор.")

    try:
        new = admin.NewSpecialist.checked(body.email, body.display_name, body.role)
    except admin.InvalidInput as invalid:
        return error(422, str(invalid))

    try:
        row, password = await admin.create_specialist(state.http, settings, caller, new)
    except admin.EmailTaken:
        return error(409, "Аккаунт с этим email уже есть.")
    except admin.InvalidInput as invalid:
        return error(422, str(invalid))
    except (admin.AdminError, httpx.HTTPError) as failure:
        # The message holds status codes and IDs, never the email or password.
        log.warning("Specialist not created: %s", failure if isinstance(failure, admin.AdminError)
                    else type(failure).__name__)
        return error(503, "Не удалось создать специалиста, попробуйте позже.")

    return JSONResponse(
        {
            "specialist": {
                "id": row["id"],
                "email": new.email,
                "role": row.get("role", new.role),
                "display_name": row.get("display_name", new.display_name),
                "is_active": row.get("is_active", True),
                "created_at": row.get("created_at"),
            },
            # Shown to the admin once; the service keeps no copy.
            "temporary_password": password,
        },
        status_code=201,
        headers={"Cache-Control": "no-store"},
    )
