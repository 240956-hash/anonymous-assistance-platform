"""Supabase access for the law base (AAP-45). Uses the secret key, so it runs
only on the server or on a team member's computer, never in the app."""

from __future__ import annotations

import os

from supabase import Client, create_client


def client() -> Client:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SECRET_KEY")
    if not url or not key:
        raise SystemExit("Set SUPABASE_URL and SUPABASE_SECRET_KEY in ai-service/.env")
    return create_client(url, key)
