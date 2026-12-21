"""Prompts of the AI lawyer from the database (AAP-48).

The admin changes them in the `settings` table, which only the admin and the
secret key can read. The service reads both prompts at most once in
CACHE_SECONDS. If the database does not answer, it keeps the prompts it read
last, or the built-in ones from app.llm, and tries again after RETRY_SECONDS.
Neither the prompts nor their versions are written to logs.
"""

from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass

import httpx

from app import llm
from app.config import Settings

SYSTEM_KEY = "ai_lawyer_system_prompt"
REWRITE_KEY = "ai_lawyer_rewrite_prompt"
CACHE_SECONDS = 300.0
RETRY_SECONDS = 60.0
FETCH_SECONDS = 1.5  # taken from the time of a question, so kept short

log = logging.getLogger("aap.ai")


@dataclass(frozen=True)
class Prompts:
    system: str
    rewrite: str


BUILT_IN = Prompts(system=llm.SYSTEM_PROMPT, rewrite=llm.REWRITE_PROMPT)


async def fetch(http: httpx.AsyncClient, settings: Settings) -> Prompts:
    """Both prompts from the database. A missing or empty one is built in."""
    response = await http.get(
        f"{settings.supabase_url}/rest/v1/settings",
        params={"select": "key,value", "key": f"in.({SYSTEM_KEY},{REWRITE_KEY})"},
        headers={
            "apikey": settings.supabase_secret_key,
            "Authorization": f"Bearer {settings.supabase_secret_key}",
        },
        timeout=FETCH_SECONDS,
    )
    response.raise_for_status()
    values = {row["key"]: row["value"] for row in response.json()}

    def value(key: str, built_in: str) -> str:
        text = values.get(key)
        return text if isinstance(text, str) and text.strip() else built_in

    return Prompts(system=value(SYSTEM_KEY, BUILT_IN.system),
                   rewrite=value(REWRITE_KEY, BUILT_IN.rewrite))


class PromptStore:
    """The current prompts, read again when the cache runs out."""

    def __init__(self, cache_seconds: float = CACHE_SECONDS, retry_seconds: float = RETRY_SECONDS):
        self.cache_seconds = cache_seconds
        self.retry_seconds = retry_seconds
        self._prompts = BUILT_IN
        self._from_database = False
        self._read_again_at = 0.0
        self._lock = asyncio.Lock()  # one reading at a time

    async def get(self, http: httpx.AsyncClient, settings: Settings) -> Prompts:
        if time.monotonic() < self._read_again_at:
            return self._prompts
        async with self._lock:
            if time.monotonic() < self._read_again_at:
                return self._prompts
            try:
                self._prompts = await asyncio.wait_for(fetch(http, settings), FETCH_SECONDS)
                self._from_database = True
                self._read_again_at = time.monotonic() + self.cache_seconds
            except (httpx.HTTPError, asyncio.TimeoutError, ValueError, KeyError, TypeError) as error:
                kept = "last read" if self._from_database else "built-in"
                log.warning("Prompts not read from the database (%s), using the %s ones",
                            type(error).__name__, kept)
                self._read_again_at = time.monotonic() + self.retry_seconds
        return self._prompts
