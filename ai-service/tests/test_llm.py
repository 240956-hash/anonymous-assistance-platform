import asyncio
import json

import httpx
import pytest

from app import llm
from app.config import Settings
from app.llm import SYSTEM_PROMPT, LlmBusy, LlmError, ask_llm, build_messages
from app.retrieval import Article

SETTINGS = Settings(
    supabase_url="https://example.supabase.co",
    supabase_secret_key="test-secret",
    llm_api_key="test-llm",
    llm_base_url="https://llm.example/v1",
    llm_model="test-model",
)
MESSAGES = [{"role": "user", "content": "?"}]

ARTICLE = Article(
    law_name="Кодекс РК об административных правонарушениях",
    article="73",
    title="Противоправные действия в сфере семейно-бытовых отношений",
    text="Текст статьи.",
    law_url="https://adilet.zan.kz/rus/docs/K1400000235",
    edition_date="2026-01-01",
    similarity=0.9,
)


def test_prompt_limits_answer_to_given_articles():
    assert "только по статьям" in SYSTEM_PROMPT
    assert "ст. <номер>" in SYSTEM_PROMPT


def test_messages_hold_only_question_and_articles():
    messages = build_messages("Что грозит за побои?", [ARTICLE])
    assert [m["role"] for m in messages] == ["system", "user"]
    user = messages[1]["content"]
    assert "статья 73" in user
    assert "<question>\nЧто грозит за побои?\n</question>" in user
    assert "user" not in user.lower().replace("<question>", "")


def test_long_article_text_is_cut():
    long_article = Article(**{**ARTICLE.__dict__, "text": "а" * 10_000})
    assert len(build_messages("?", [long_article])[1]["content"]) < 5_000


def reply(content):
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def run_llm(handler):
    """Call ask_llm with the provider replaced by handler, without network."""

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            return await ask_llm(http, SETTINGS, MESSAGES)

    return asyncio.run(run())


def test_request_uses_the_configured_provider():
    sent = []

    def provider(request):
        sent.append(request)
        return reply(" Ответ. ")

    assert run_llm(provider) == "Ответ."
    assert str(sent[0].url) == "https://llm.example/v1/chat/completions"
    assert sent[0].headers["Authorization"] == "Bearer test-llm"
    body = json.loads(sent[0].content)
    assert body["model"] == "test-model" and body["messages"] == MESSAGES


@pytest.mark.parametrize("response", [
    httpx.Response(402, json={"message": "no budget"}),
    httpx.Response(500, text="oops"),
    httpx.Response(200, text="not json"),
    httpx.Response(200, json=["unexpected"]),
    reply(""),
    reply(None),
    reply([{"type": "text", "text": "parts instead of a string"}]),
])
def test_unusable_answer_is_llm_error(response):
    with pytest.raises(LlmError):
        run_llm(lambda request: response)


def test_timeout_is_llm_error():
    def provider(request):
        raise httpx.ReadTimeout("slow")

    with pytest.raises(LlmError):
        run_llm(provider)


@pytest.fixture
def pauses(monkeypatch):
    """Record the pauses before a retry instead of waiting."""
    made = []

    async def no_wait(seconds):
        made.append(seconds)

    monkeypatch.setattr(llm.asyncio, "sleep", no_wait)
    return made


@pytest.mark.parametrize("status", [429, 503])
def test_busy_provider_is_asked_once_more_after_a_pause(pauses, status):
    responses = [httpx.Response(status), reply("Ответ.")]

    assert run_llm(lambda request: responses.pop(0)) == "Ответ."
    assert pauses == [llm.RETRY_PAUSE_SECONDS]


@pytest.mark.parametrize("statuses", [(429, 429), (503, 503), (429, 503), (503, 429)])
def test_second_refusal_is_busy_without_more_retries(pauses, statuses):
    sent = []

    def provider(request):
        sent.append(request)
        return httpx.Response(statuses[len(sent) - 1])

    with pytest.raises(LlmBusy):
        run_llm(provider)
    assert len(sent) == 2


def test_other_errors_are_not_repeated(pauses):
    sent = []

    def provider(request):
        sent.append(request)
        return httpx.Response(500)

    with pytest.raises(LlmError) as failure:
        run_llm(provider)
    assert len(sent) == 1 and not isinstance(failure.value, LlmBusy)
