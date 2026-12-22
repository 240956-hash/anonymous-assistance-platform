"""POST /admin/specialists (AAP-48): only an admin creates specialists."""

import json
import logging
import string

import httpx
import pytest
from fastapi.testclient import TestClient

from app import admin, main

ADMIN_ID = "ad000000-0000-0000-0000-0000000000ad"
TOKENS = {
    "admin-token": ADMIN_ID,
    "user-token": "a0000000-0000-0000-0000-00000000000a",
    "specialist-token": "5a000000-0000-0000-0000-00000000005a",
}
NEW_USER_ID = "0e000000-0000-0000-0000-00000000000e"
EMAIL = "new.lawyer@example.com"
BODY = {"email": " New.Lawyer@Example.com ", "display_name": "  Айгерим  Н. ", "role": "lawyer"}


class Supabase:
    """Auth, the admins table and create_specialist_row, without network."""

    def __init__(self):
        self.calls = []
        self.existing_emails = set()
        self.row_fails = False
        self.delete_fails = False
        self.auth_code = None
        self.created = None
        self.rpc_body = None

    async def __call__(self, request):
        path, method = request.url.path, request.method
        self.calls.append((method, path))
        if path == "/auth/v1/user":
            token = request.headers["Authorization"].removeprefix("Bearer ")
            if token not in TOKENS:
                return httpx.Response(401, json={"msg": "invalid"})
            return httpx.Response(200, json={"id": TOKENS[token]})
        assert request.headers["apikey"] == "test-secret"
        if path == "/rest/v1/admins":
            wanted = request.url.params["user_id"].removeprefix("eq.")
            return httpx.Response(200, json=[{"user_id": wanted}] if wanted == ADMIN_ID else [])
        if path == "/auth/v1/admin/users" and method == "POST":
            self.created = json.loads(request.content)
            if self.created["email"] in self.existing_emails:
                return httpx.Response(422, json={"code": 422, "error_code": "email_exists",
                                                 "msg": "already registered"})
            if self.created["email"].endswith(".invalid"):
                return httpx.Response(400, json={"code": 400, "error_code": "validation_failed",
                                                 "msg": "Unable to validate email address"})
            if self.auth_code:
                return httpx.Response(422, json={"code": 422, "error_code": self.auth_code})
            return httpx.Response(200, json={"id": NEW_USER_ID, "email": self.created["email"]})
        if path == f"/auth/v1/admin/users/{NEW_USER_ID}" and method == "DELETE":
            return httpx.Response(500 if self.delete_fails else 200, json={})
        if path == "/rest/v1/rpc/create_specialist_row":
            self.rpc_body = json.loads(request.content)
            if self.row_fails:
                return httpx.Response(500, json={"message": "failed"})
            return httpx.Response(200, json={
                "id": "5c000000-0000-0000-0000-00000000005c", "user_id": NEW_USER_ID,
                "role": self.rpc_body["role"], "display_name": self.rpc_body["display_name"],
                "is_active": True, "created_at": "2026-12-21T12:00:00+00:00"})
        raise AssertionError(f"unexpected call {method} {path}")


@pytest.fixture
def supabase():
    return Supabase()


@pytest.fixture
def client(monkeypatch, supabase):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "test-secret")
    monkeypatch.setenv("LLM_API_KEY", "test-llm")
    monkeypatch.setenv("LLM_BASE_URL", "https://llm.example/v1")
    monkeypatch.setenv("LLM_MODEL", "test-model")
    with TestClient(main.app) as c:
        main.app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(supabase))
        yield c


def create(client, token="admin-token", body=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.post("/admin/specialists", json=BODY if body is None else body, headers=headers)


def test_admin_creates_a_specialist(client, supabase):
    response = create(client)

    assert response.status_code == 201
    body = response.json()
    assert body["specialist"] == {
        "id": "5c000000-0000-0000-0000-00000000005c", "email": EMAIL, "role": "lawyer",
        "display_name": "Айгерим Н.", "is_active": True, "created_at": "2026-12-21T12:00:00+00:00"}
    assert set(body) == {"specialist", "temporary_password"}
    assert response.headers["Cache-Control"] == "no-store"
    # The auth account gets the password that the admin receives, confirmed,
    # and the flag that makes the specialist web ask for a new password.
    assert supabase.created == {"email": EMAIL, "password": body["temporary_password"],
                                "email_confirm": True,
                                "user_metadata": {"must_change_password": True}}
    # The row is created in the name of the admin who called, for the audit.
    assert supabase.rpc_body == {"admin_id": ADMIN_ID, "user_id": NEW_USER_ID, "role": "lawyer",
                                 "display_name": "Айгерим Н."}


def test_the_answer_holds_no_auth_account_id(client):
    assert NEW_USER_ID not in create(client).text


@pytest.mark.parametrize("token", ["user-token", "specialist-token"])
def test_user_and_specialist_are_refused(client, supabase, token):
    response = create(client, token)

    assert response.status_code == 403
    assert ("POST", "/auth/v1/admin/users") not in supabase.calls
    assert supabase.rpc_body is None


@pytest.mark.parametrize("token", [None, "expired"])
def test_without_a_valid_session_is_401(client, supabase, token):
    assert create(client, token).status_code == 401
    assert ("POST", "/auth/v1/admin/users") not in supabase.calls


def test_existing_email_is_409_without_a_row(client, supabase):
    supabase.existing_emails.add(EMAIL)
    assert create(client).status_code == 409
    assert supabase.rpc_body is None


def test_email_refused_by_auth_is_422_without_a_row(client, supabase):
    response = create(client, body={**BODY, "email": "someone@mail.invalid"})
    assert response.status_code == 422 and response.json()["detail"] == "Неверный email."
    assert supabase.rpc_body is None


def test_password_refused_by_auth_is_503(client, supabase):
    supabase.auth_code = "weak_password"
    response = create(client)
    assert response.status_code == 503 and supabase.rpc_body is None


def test_failed_row_removes_the_auth_account(client, supabase):
    supabase.row_fails = True
    response = create(client)

    assert response.status_code == 503 and "temporary_password" not in response.text
    assert ("DELETE", f"/auth/v1/admin/users/{NEW_USER_ID}") in supabase.calls


def test_account_left_without_a_role_is_logged_without_email_or_password(client, supabase, caplog):
    supabase.row_fails = supabase.delete_fails = True
    with caplog.at_level(logging.DEBUG):
        assert create(client).status_code == 503

    assert NEW_USER_ID in caplog.text  # so that the owner can delete it
    assert EMAIL not in caplog.text and supabase.created["password"] not in caplog.text


def test_supabase_down_is_503(client, monkeypatch):
    async def down(http, settings, user_id):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(admin, "is_admin", down)
    assert create(client).status_code == 503


@pytest.mark.parametrize("body", [
    {**BODY, "email": "not-an-email"},
    {**BODY, "email": "a" * 250 + "@example.com"},
    {**BODY, "display_name": "   "},
    {**BODY, "display_name": "я" * 101},
])
def test_invalid_input_is_422_without_an_account(client, supabase, body):
    assert create(client, body=body).status_code == 422
    assert ("POST", "/auth/v1/admin/users") not in supabase.calls


@pytest.mark.parametrize("body", [{**BODY, "role": "admin"}, {"email": EMAIL}])
def test_malformed_body_is_422_without_echo(client, supabase, body):
    response = create(client, body=body)
    assert response.status_code == 422 and "display_name" in response.json()["detail"]
    assert "admin" not in response.json()["detail"]
    assert EMAIL not in response.text


def test_logs_hold_neither_email_nor_password(client, caplog):
    with caplog.at_level(logging.DEBUG):
        response = create(client)

    assert EMAIL not in caplog.text and "Айгерим" not in caplog.text
    assert response.json()["temporary_password"] not in caplog.text
    assert "POST /admin/specialists 201" in caplog.text


def test_temporary_password_is_strong_and_new_each_time():
    passwords = {admin.temporary_password() for _ in range(50)}
    assert len(passwords) == 50
    for password in passwords:
        assert len(password) == admin.PASSWORD_CHARS
        for alphabet in admin.PASSWORD_ALPHABETS:
            assert any(c in alphabet for c in password)
        assert not set(password) & set(string.whitespace)


def test_no_browser_origin_is_allowed_by_default(client):
    response = client.options("/admin/specialists", headers={
        "Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in response.headers


def test_cors_origins_are_read_from_a_list():
    assert main.cors_origins("") == []
    assert main.cors_origins(" https://a.example/ , http://localhost:5173,") == [
        "https://a.example", "http://localhost:5173"]
