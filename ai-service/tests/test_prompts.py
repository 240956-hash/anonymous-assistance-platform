import asyncio
import logging
import re
import time
from pathlib import Path

import httpx
import pytest

from app import llm, prompts
from app.config import Settings
from app.prompts import BUILT_IN, REWRITE_KEY, SYSTEM_KEY, Prompts, PromptStore

SETTINGS = Settings(
    supabase_url="https://example.supabase.co",
    supabase_secret_key="test-secret",
    llm_api_key="test-llm",
    llm_base_url="https://llm.example/v1",
    llm_model="test-model",
)
MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
STORED = {SYSTEM_KEY: "Системный промпт из базы.", REWRITE_KEY: "Промпт переписывания из базы."}


def rows(values):
    return httpx.Response(200, json=[{"key": k, "value": v} for k, v in values.items()])


class Database:
    """The settings table behind PostgREST, with a switch to make it fail."""

    def __init__(self, values=None):
        self.values = dict(STORED if values is None else values)
        self.failure = None  # an exception, a status code or a delay in seconds
        self.requests = []

    async def __call__(self, request):
        self.requests.append(request)
        if isinstance(self.failure, Exception):
            raise self.failure
        if isinstance(self.failure, int):
            return httpx.Response(self.failure, json={"message": "error"})
        if isinstance(self.failure, float):
            await asyncio.sleep(self.failure)
        return rows(self.values)


def read(store, database, times=1):
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(database)) as http:
            return [await store.get(http, SETTINGS) for _ in range(times)]

    return asyncio.run(run())


def test_migration_seeds_the_built_in_prompts():
    """The database starts with the same text as the code: the final
    measurement of AAP-62 runs on it, so moving it must not change it."""
    [migration] = MIGRATIONS.glob("*_settings_prompts.sql")
    seeded = dict(re.findall(r"\('([a-z_]+)', \$prompt\$(.*?)\$prompt\$\)", migration.read_text("utf-8"),
                             re.S))
    assert seeded == {SYSTEM_KEY: llm.SYSTEM_PROMPT, REWRITE_KEY: llm.REWRITE_PROMPT}


def test_prompts_are_read_with_the_secret_key():
    database = Database()
    [got] = read(PromptStore(), database)

    assert got == Prompts(system=STORED[SYSTEM_KEY], rewrite=STORED[REWRITE_KEY])
    [request] = database.requests
    assert request.url.path == "/rest/v1/settings"
    assert request.url.params["key"] == f"in.({SYSTEM_KEY},{REWRITE_KEY})"
    assert request.headers["apikey"] == "test-secret"
    assert request.headers["Authorization"] == "Bearer test-secret"


def test_prompts_are_cached():
    database = Database()
    read(PromptStore(), database, times=5)
    assert len(database.requests) == 1


def test_prompts_are_read_again_after_the_cache_runs_out():
    database = Database()
    store = PromptStore(cache_seconds=0.0)
    first = read(store, database)[0]
    database.values[SYSTEM_KEY] = "Новый промпт."
    second = read(store, database)[0]

    assert first.system == STORED[SYSTEM_KEY] and second.system == "Новый промпт."
    assert len(database.requests) == 2


@pytest.mark.parametrize("failure", [httpx.ConnectError("down"), 500, 401])
def test_without_the_database_the_built_in_prompts_are_used(failure):
    database = Database()
    database.failure = failure
    assert read(PromptStore(), database) == [BUILT_IN]


def test_slow_database_is_not_waited_for(monkeypatch):
    monkeypatch.setattr(prompts, "FETCH_SECONDS", 0.1)
    database = Database()
    database.failure = 1.0
    started = time.monotonic()
    assert read(PromptStore(), database) == [BUILT_IN]
    assert time.monotonic() - started < 0.5


def test_failure_keeps_the_prompts_read_last():
    database = Database()
    store = PromptStore(cache_seconds=0.0)
    read(store, database)
    database.failure = httpx.ConnectError("down")
    assert read(store, database)[0].system == STORED[SYSTEM_KEY]


def test_failure_is_not_retried_at_once():
    database = Database()
    database.failure = 500
    read(PromptStore(retry_seconds=60.0), database, times=3)
    assert len(database.requests) == 1


def test_failure_is_retried_later():
    database = Database()
    database.failure = 500
    store = PromptStore(retry_seconds=0.0)
    read(store, database)
    database.failure = None
    assert read(store, database)[0].system == STORED[SYSTEM_KEY]


@pytest.mark.parametrize("values", [{}, {SYSTEM_KEY: "   "}, {SYSTEM_KEY: None}])
def test_missing_or_empty_prompt_is_built_in(values):
    got = read(PromptStore(), Database(values))[0]
    assert got.system == llm.SYSTEM_PROMPT and got.rewrite == llm.REWRITE_PROMPT


def test_malformed_answer_is_built_in():
    async def broken(request):
        return httpx.Response(200, json={"unexpected": "shape"})

    assert read(PromptStore(), broken) == [BUILT_IN]


def test_logs_hold_neither_prompts_nor_versions(caplog):
    database = Database()
    store = PromptStore(cache_seconds=0.0)
    with caplog.at_level(logging.DEBUG):
        read(store, database)
        database.failure = httpx.ConnectError("down")
        read(store, database)

    assert STORED[SYSTEM_KEY] not in caplog.text and "version" not in caplog.text
    assert "ConnectError" in caplog.text and "last read" in caplog.text
