"""Settings from environment variables (AAP-46).

Keys live in Render settings and GitHub Secrets, locally in ai-service/.env.
Error messages name the missing variable, never a value.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

REQUIRED = ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "GROQ_API_KEY")


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_secret_key: str
    groq_api_key: str
    groq_model: str = "llama-3.3-70b-versatile"
    max_question_chars: int = 1000
    match_count: int = 5
    min_similarity: float = 0.75
    rate_limit: int = 10
    rate_window_seconds: int = 600
    groq_timeout_seconds: float = 10.0


def load_settings() -> Settings:
    missing = [name for name in REQUIRED if not os.environ.get(name)]
    if missing:
        raise RuntimeError("Missing environment variables: " + ", ".join(missing))
    env = os.environ
    return Settings(
        supabase_url=env["SUPABASE_URL"].rstrip("/"),
        supabase_secret_key=env["SUPABASE_SECRET_KEY"],
        groq_api_key=env["GROQ_API_KEY"],
        groq_model=env.get("GROQ_MODEL", Settings.groq_model),
        max_question_chars=int(env.get("MAX_QUESTION_CHARS", Settings.max_question_chars)),
        match_count=int(env.get("MATCH_COUNT", Settings.match_count)),
        min_similarity=float(env.get("MIN_SIMILARITY", Settings.min_similarity)),
        rate_limit=int(env.get("RATE_LIMIT", Settings.rate_limit)),
        rate_window_seconds=int(env.get("RATE_WINDOW_SECONDS", Settings.rate_window_seconds)),
        groq_timeout_seconds=float(env.get("GROQ_TIMEOUT_SECONDS", Settings.groq_timeout_seconds)),
    )
