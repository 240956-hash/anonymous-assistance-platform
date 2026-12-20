import asyncio
import json
import time
from dataclasses import replace

import httpx
import pytest

from app import retrieval
from app.config import Settings

SETTINGS = Settings(
    supabase_url="https://example.supabase.co",
    supabase_secret_key="test-secret",
    llm_api_key="test-llm",
    llm_base_url="https://llm.example/v1",
    llm_model="test-model",
)
QUESTION = "Он не отдаёт мои документы, что делать?"
REWRITTEN = "Удержание документов; самоуправство"

# The fake vector tells the fake database which text it was computed from.
VECTORS = {QUESTION: [1.0], REWRITTEN: [2.0]}


def row(article, similarity):
    return {"law_name": "УК РК", "article": article, "title": "", "text": f"Текст {article} {similarity}.",
            "law_url": "https://adilet.zan.kz/rus/docs/K1400000226", "edition_date": None,
            "similarity": similarity}


def reply(content):
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


class Network:
    """Supabase and the LLM provider: each answer may be a response or a coroutine function."""

    def __init__(self, llm, question_rows=(), rewritten_rows=()):
        self.llm = llm
        self.rows = {"[1.0000000]": question_rows, "[2.0000000]": rewritten_rows}
        self.searches = []
        self.llm_requests = []

    async def __call__(self, request):
        if request.url.host == "llm.example":
            self.llm_requests.append(request)
            return await self.llm() if callable(self.llm) else self.llm
        vector = json.loads(request.content)["query_embedding"]
        self.searches.append(vector)
        rows = self.rows[vector]
        return rows if isinstance(rows, httpx.Response) else httpx.Response(200, json=list(rows))


@pytest.fixture(autouse=True)
def fake_vectors(monkeypatch):
    monkeypatch.setattr(retrieval, "embed", lambda text: VECTORS[text])


def find(network, settings=SETTINGS):
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(network)) as http:
            return await retrieval.find_articles(http, settings, QUESTION)

    return asyncio.run(run())


def test_articles_of_both_searches_are_joined_by_similarity():
    network = Network(reply(REWRITTEN),
                      question_rows=[row("73", 0.84), row("60", 0.82)],
                      rewritten_rows=[row("110", 0.90), row("60", 0.86)])

    found = find(network)
    # Article 60 is found twice and returned once, with its better part.
    assert [(a.article, a.similarity) for a in found] == [("110", 0.90), ("60", 0.86), ("73", 0.84)]
    assert found[1].text == "Текст 60 0.86."
    assert sorted(network.searches) == ["[1.0000000]", "[2.0000000]"]


def test_joined_result_is_not_longer_than_one_search():
    network = Network(reply(REWRITTEN),
                      question_rows=[row(str(n), 0.80 + n / 1000) for n in range(1, 6)],
                      rewritten_rows=[row(str(n), 0.80 + n / 1000) for n in range(11, 16)])

    assert [a.article for a in find(network)] == ["15", "14", "13", "12", "11"]


def test_weak_matches_are_dropped():
    network = Network(reply(REWRITTEN), question_rows=[row("73", 0.74)], rewritten_rows=[row("110", 0.75)])

    assert [a.article for a in find(network)] == ["110"]


@pytest.mark.parametrize("answer", [
    httpx.Response(429), httpx.Response(503), httpx.Response(500), httpx.Response(200, text="not json"),
    reply(""),
])
def test_provider_error_leaves_the_search_by_the_question(answer):
    network = Network(answer, question_rows=[row("73", 0.84)])

    assert [a.article for a in find(network)] == ["73"]
    assert network.searches == ["[1.0000000]"]
    assert len(network.llm_requests) == 1  # the rewriting is never repeated


def test_rewriting_timeout_leaves_the_search_by_the_question():
    async def hang():
        await asyncio.sleep(30)

    network = Network(hang, question_rows=[row("73", 0.84)])
    started = time.monotonic()
    found = find(network, replace(SETTINGS, rewrite_timeout_seconds=0.1))

    assert [a.article for a in found] == ["73"]
    assert time.monotonic() - started < 2


def test_failed_second_search_leaves_the_search_by_the_question():
    network = Network(reply(REWRITTEN), question_rows=[row("73", 0.84)], rewritten_rows=httpx.Response(500))

    assert [a.article for a in find(network)] == ["73"]


def test_slow_second_search_is_not_waited_for(monkeypatch):
    monkeypatch.setattr(retrieval, "REWRITTEN_SEARCH_SECONDS", 0.2)

    def slow(text):
        if text == REWRITTEN:
            time.sleep(1)
        return VECTORS[text]

    monkeypatch.setattr(retrieval, "embed", slow)
    network = Network(reply(REWRITTEN), question_rows=[row("73", 0.84)], rewritten_rows=[row("110", 0.9)])

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(network)) as http:
            started = time.monotonic()
            found = await retrieval.find_articles(http, SETTINGS, QUESTION)
            return found, time.monotonic() - started

    found, seconds = asyncio.run(run())
    assert [a.article for a in found] == ["73"]
    assert seconds < 0.7


def test_failed_search_by_the_question_is_an_error():
    network = Network(reply(REWRITTEN), question_rows=httpx.Response(500), rewritten_rows=[row("110", 0.9)])

    with pytest.raises(httpx.HTTPError):
        find(network)
