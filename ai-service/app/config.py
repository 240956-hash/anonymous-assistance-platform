"""Settings from environment variables (AAP-46).

Keys live in Render settings and GitHub Secrets, locally in ai-service/.env.
Error messages name the missing variable, never a value.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

REQUIRED = ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "LLM_API_KEY", "LLM_BASE_URL", "LLM_MODEL")


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_secret_key: str
    llm_api_key: str
    llm_base_url: str
    llm_model: str
    max_question_chars: int = 1000
    match_count: int = 5
    min_similarity: float = 0.75
    rate_limit: int = 10
    rate_window_seconds: int = 600
    ask_timeout_seconds: float = 14.0  # the whole /ask, 1 s less than the app waits
    rewrite_timeout_seconds: float = 2.5
    llm_timeout_seconds: float = 10.0  # both attempts and the pause together
    llm_first_attempt_seconds: float = 6.0


def load_settings() -> Settings:
    missing = [name for name in REQUIRED if not os.environ.get(name)]
    if missing:
        raise RuntimeError("Missing environment variables: " + ", ".join(missing))
    env = os.environ
    return Settings(
        supabase_url=env["SUPABASE_URL"].rstrip("/"),
        supabase_secret_key=env["SUPABASE_SECRET_KEY"],
        llm_api_key=env["LLM_API_KEY"],
        llm_base_url=env["LLM_BASE_URL"].rstrip("/"),
        llm_model=env["LLM_MODEL"],
        max_question_chars=int(env.get("MAX_QUESTION_CHARS", Settings.max_question_chars)),
        match_count=int(env.get("MATCH_COUNT", Settings.match_count)),
        min_similarity=float(env.get("MIN_SIMILARITY", Settings.min_similarity)),
        rate_limit=int(env.get("RATE_LIMIT", Settings.rate_limit)),
        rate_window_seconds=int(env.get("RATE_WINDOW_SECONDS", Settings.rate_window_seconds)),
        ask_timeout_seconds=float(env.get("ASK_TIMEOUT_SECONDS", Settings.ask_timeout_seconds)),
        rewrite_timeout_seconds=float(
            env.get("REWRITE_TIMEOUT_SECONDS", Settings.rewrite_timeout_seconds)
        ),
        llm_timeout_seconds=float(env.get("LLM_TIMEOUT_SECONDS", Settings.llm_timeout_seconds)),
        llm_first_attempt_seconds=float(
            env.get("LLM_FIRST_ATTEMPT_SECONDS", Settings.llm_first_attempt_seconds)
        ),
    )
