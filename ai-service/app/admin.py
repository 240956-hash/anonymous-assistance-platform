"""Create a specialist account for the admin (AAP-48, threats S2 and S5).

Only an account with a row in `admins` may call it. The service creates the
auth account with the secret key, then the `specialists` row through
create_specialist_row, which checks the admin again and writes the audit entry
with the admin as the actor. If the row cannot be created, the auth account is
deleted again, so no account without a role is left behind.

The admin gets the new row and a temporary password, once. The password and the
email are never logged or stored by the service. The account is marked with
must_change_password in its user_metadata, so that the specialist web asks for
a new password at the first sign-in (AAP-76). The specialist can edit that
field, so it only decides whether the web shows the screen.
"""

from __future__ import annotations

import re
import secrets
import string
from dataclasses import dataclass

import httpx

from app.config import Settings

ROLES = ("lawyer", "psychologist")
MAX_EMAIL_CHARS = 254
MAX_NAME_CHARS = 100
PASSWORD_CHARS = 20
# The user_metadata flag that admin-web reads (admin-web/src/lib/auth.ts).
MUST_CHANGE_PASSWORD = "must_change_password"
TIMEOUT_SECONDS = 10.0
EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
# Auth may demand each kind of character; one of each is always included.
PASSWORD_ALPHABETS = (string.ascii_lowercase, string.ascii_uppercase, string.digits, "-_.!@#%^*")


class AdminError(Exception):
    """Supabase did not do what was asked. Holds no email or password."""


class EmailTaken(AdminError):
    """An auth account with this email already exists."""


class InvalidInput(ValueError):
    """The email, the name or the role is not acceptable."""


@dataclass(frozen=True)
class NewSpecialist:
    email: str
    display_name: str
    role: str

    @classmethod
    def checked(cls, email: str, display_name: str, role: str) -> NewSpecialist:
        email = email.strip().lower()
        display_name = " ".join(display_name.split())
        if len(email) > MAX_EMAIL_CHARS or not EMAIL.fullmatch(email):
            raise InvalidInput("Неверный email.")
        if not 1 <= len(display_name) <= MAX_NAME_CHARS:
            raise InvalidInput(f"Имя должно быть от 1 до {MAX_NAME_CHARS} символов.")
        if role not in ROLES:
            raise InvalidInput("Роль должна быть lawyer или psychologist.")
        return cls(email, display_name, role)


def _headers(settings: Settings) -> dict[str, str]:
    return {
        "apikey": settings.supabase_secret_key,
        "Authorization": f"Bearer {settings.supabase_secret_key}",
    }


def temporary_password() -> str:
    chars = [secrets.choice(alphabet) for alphabet in PASSWORD_ALPHABETS]
    everything = "".join(PASSWORD_ALPHABETS)
    chars += [secrets.choice(everything) for _ in range(PASSWORD_CHARS - len(chars))]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


async def is_admin(http: httpx.AsyncClient, settings: Settings, user_id: str) -> bool:
    response = await http.get(
        f"{settings.supabase_url}/rest/v1/admins",
        params={"select": "user_id", "user_id": f"eq.{user_id}"},
        headers=_headers(settings),
        timeout=5.0,
    )
    response.raise_for_status()
    return len(response.json()) == 1


async def _create_auth_user(http: httpx.AsyncClient, settings: Settings, email: str,
                            password: str) -> str:
    response = await http.post(
        f"{settings.supabase_url}/auth/v1/admin/users",
        json={"email": email, "password": password, "email_confirm": True,
              "user_metadata": {MUST_CHANGE_PASSWORD: True}},
        headers=_headers(settings),
        timeout=TIMEOUT_SECONDS,
    )
    if response.status_code in (400, 422):
        try:
            code = response.json().get("error_code")
        except (ValueError, AttributeError):
            code = None
        if code in ("email_exists", "user_already_exists"):
            raise EmailTaken
        if code == "weak_password":  # the generated password breaks the Auth settings
            raise AdminError(f"auth {response.status_code} {code}")
        raise InvalidInput("Неверный email.")
    if response.status_code >= 400:
        raise AdminError(f"auth {response.status_code}")
    user_id = response.json().get("id")
    if not user_id:
        raise AdminError("auth answer without id")
    return str(user_id)


async def _delete_auth_user(http: httpx.AsyncClient, settings: Settings, user_id: str) -> bool:
    try:
        response = await http.delete(f"{settings.supabase_url}/auth/v1/admin/users/{user_id}",
                                     headers=_headers(settings), timeout=TIMEOUT_SECONDS)
    except httpx.HTTPError:
        return False
    return response.status_code < 400


async def _create_row(http: httpx.AsyncClient, settings: Settings, admin_id: str, user_id: str,
                      new: NewSpecialist) -> dict:
    response = await http.post(
        f"{settings.supabase_url}/rest/v1/rpc/create_specialist_row",
        json={"admin_id": admin_id, "user_id": user_id, "role": new.role,
              "display_name": new.display_name},
        headers=_headers(settings),
        timeout=TIMEOUT_SECONDS,
    )
    if response.status_code >= 400:
        raise AdminError(f"rpc {response.status_code}")
    row = response.json()
    if isinstance(row, list):  # PostgREST may return a composite as one row
        row = row[0] if row else {}
    if not isinstance(row, dict) or not row.get("id"):
        raise AdminError("rpc answer without id")
    return row


async def create_specialist(http: httpx.AsyncClient, settings: Settings, admin_id: str,
                            new: NewSpecialist) -> tuple[dict, str]:
    """The new specialists row and the temporary password."""
    password = temporary_password()
    user_id = await _create_auth_user(http, settings, new.email, password)
    try:
        row = await _create_row(http, settings, admin_id, user_id, new)
    except (httpx.HTTPError, AdminError) as error:
        if not await _delete_auth_user(http, settings, user_id):
            raise AdminError(f"{error}; auth account {user_id} left without a role") from None
        raise AdminError(str(error) or type(error).__name__) from None
    return row, password
