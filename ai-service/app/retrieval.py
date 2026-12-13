"""Find law articles for a question (AAP-46).

The question becomes a vector locally (lawbase.embeddings) and is matched in
Supabase with match_law_chunks, which only the secret key may call.
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx
from starlette.concurrency import run_in_threadpool

from app.config import Settings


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

    return embed_query(question)


async def find_articles(http: httpx.AsyncClient, settings: Settings, question: str) -> list[Article]:
    vector = await run_in_threadpool(embed, question)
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
    articles = [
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
    return [a for a in articles if a.similarity >= settings.min_similarity]
