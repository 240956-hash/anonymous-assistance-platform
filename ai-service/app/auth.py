"""Check the app user's token with Supabase Auth (AAP-46, threat X6).

Supabase answers for the token itself, so a deleted account or an expired
session is rejected even if the token still looks valid.
"""

from __future__ import annotations

import httpx

from app.config import Settings


class AuthError(Exception):
    """The token is missing, expired or does not belong to a user."""


def bearer_token(header: str | None) -> str:
    if not header:
        raise AuthError
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise AuthError
    return token.strip()


async def user_id_from_token(http: httpx.AsyncClient, settings: Settings, token: str) -> str:
    response = await http.get(
        f"{settings.supabase_url}/auth/v1/user",
        headers={"apikey": settings.supabase_secret_key, "Authorization": f"Bearer {token}"},
        timeout=5.0,
    )
    if response.status_code in (401, 403):
        raise AuthError
    response.raise_for_status()
    user_id = response.json().get("id")
    if not user_id:
        raise AuthError
    return str(user_id)
