"""Find law articles for a question (AAP-46, AAP-79).

The user's words and the words of the law differ, so the search runs twice:
by the question itself and by its rewriting into legal terms (app.llm). Each
text becomes a vector locally (lawbase.embeddings) and is matched in Supabase
with match_law_chunks, which only the secret key may call.
"""

from __future__ import annotations

import asyncio
import threading
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import httpx

from app import llm
from app.config import Settings

# The rewriting and the search by it. When they take longer, the articles
# found by the question itself are used, and the answer keeps its time.
REWRITTEN_SEARCH_SECONDS = 4.0

Rewrite = Callable[[httpx.AsyncClient, Settings, str], Awaitable[str | None]]

# Two searches run at once. Without the lock both could load the model, which
# does not fit into the memory of the Render plan.
_embedding = threading.Lock()


@dataclass(frozen=True)
class Article:
    law_name: str
    article: str
    title: str
    text: str
    law_url: str
    edition_date: str | None
    similarity: float


def embed(question: str) -> list[float]:
    # Imported here so tests and the health check do not load the model.
    from lawbase.embeddings import embed_query

    with _embedding:
        return embed_query(question)


async def _search(http: httpx.AsyncClient, settings: Settings, text: str) -> list[Article]:
    # Unlike run_in_threadpool, to_thread stops waiting when the time is up.
    vector = await asyncio.to_thread(embed, text)
    response = await http.post(
        f"{settings.supabase_url}/rest/v1/rpc/match_law_chunks",
        json={
            "query_embedding": "[" + ",".join(f"{x:.7f}" for x in vector) + "]",
            "match_count": settings.match_count,
        },
        headers={
            "apikey": settings.supabase_secret_key,
            "Authorization": f"Bearer {settings.supabase_secret_key}",
        },
        timeout=5.0,
    )
    response.raise_for_status()
    return [
        Article(
            law_name=row["law_name"],
            article=row["article"],
            title=row.get("title") or "",
            text=row["text"],
            law_url=row["law_url"],
            edition_date=row.get("edition_date"),
            similarity=float(row["similarity"]),
        )
        for row in response.json()
    ]


async def _search_rewritten(http: httpx.AsyncClient, settings: Settings, question: str,
                            rewrite: Rewrite) -> list[Article]:
    """Articles found by the rewritten question, or none if the provider or
    the database failed or was slow: the search by the question is enough."""

    async def run() -> list[Article]:
        rewritten = await rewrite(http, settings, question)
        return await _search(http, settings, rewritten) if rewritten else []

    try:
        return await asyncio.wait_for(run(), REWRITTEN_SEARCH_SECONDS)
    except (httpx.HTTPError, asyncio.TimeoutError):
        return []


async def find_articles(http: httpx.AsyncClient, settings: Settings, question: str,
                        rewrite: Rewrite = llm.rewrite_question) -> list[Article]:
    """The best match_count articles of both searches, most similar first."""
    extra = asyncio.create_task(_search_rewritten(http, settings, question, rewrite))
    try:
        found = await _search(http, settings, question) + await extra
    finally:
        extra.cancel()
    best: dict[tuple[str, str], Article] = {}
    for article in sorted(found, key=lambda a: a.similarity, reverse=True):
        if article.similarity >= settings.min_similarity:
            best.setdefault((article.law_name, article.article), article)
    return list(best.values())[:settings.match_count]
