import logging

import httpx
import pytest
from fastapi.testclient import TestClient

from app import auth, llm, main, retrieval
from app.retrieval import Article

QUESTION = "Какой штраф за побои в семье?"
ARTICLE = Article("КоАП РК", "73", "Семейно-бытовые отношения", "Текст.",
                  "https://adilet.zan.kz/rus/docs/K1400000235", "2026-01-01", 0.9)


@pytest.fixture
def calls():
    return {"llm": 0, "messages": None}


@pytest.fixture
def env(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "test-secret")
    monkeypatch.setenv("LLM_API_KEY", "test-llm")
    monkeypatch.setenv("LLM_BASE_URL", "https://llm.example/v1")
    monkeypatch.setenv("LLM_MODEL", "test-model")
    monkeypatch.setenv("RATE_LIMIT", "3")


@pytest.fixture
def client(env, monkeypatch, calls):
    async def fake_user(http, settings, token):
        if token != "good":
            raise auth.AuthError
        return "user-1"

    async def fake_find(http, settings, question):
        return [ARTICLE]

    async def fake_llm(http, settings, messages):
        calls["llm"] += 1
        calls["messages"] = messages
        return "Штраф по ст. 73 КоАП РК."

    monkeypatch.setattr(auth, "user_id_from_token", fake_user)
    monkeypatch.setattr(retrieval, "find_articles", fake_find)
    monkeypatch.setattr(llm, "ask_llm", fake_llm)
    with TestClient(main.app) as c:
        yield c


def ask(client, question=QUESTION, token="good"):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.post("/ask", json={"question": question}, headers=headers)


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_without_token_is_401(client):
    assert ask(client, token=None).status_code == 401


def test_bad_token_is_401(client):
    assert ask(client, token="expired").status_code == 401


def test_answer_has_articles_and_disclaimer(client, calls):
    body = ask(client).json()
    assert body["answer"] == "Штраф по ст. 73 КоАП РК."
    assert body["articles"][0]["article"] == "73"
    assert body["articles"][0]["url"].startswith("https://adilet.zan.kz/")
    assert body["disclaimer"] == "Не является юридической консультацией."
    assert body["sos"] is False


def test_llm_gets_no_user_data(client, calls):
    ask(client)
    sent = str(calls["messages"])
    assert "user-1" not in sent and "good" not in sent


def test_threat_sets_sos(client):
    assert ask(client, "Он сказал, что убьет меня").json()["sos"] is True


def test_too_long_question_is_413(client, calls):
    response = ask(client, "а" * 1001)
    assert response.status_code == 413
    assert calls["llm"] == 0


def test_huge_body_is_413(client):
    response = client.post("/ask", content=b"x" * 20_000,
                           headers={"Authorization": "Bearer good", "Content-Type": "application/json"})
    assert response.status_code == 413


def test_empty_question_is_422(client):
    assert ask(client, "   ").status_code == 422


def test_rate_limit_is_429(client):
    statuses = [ask(client).status_code for _ in range(4)]
    assert statuses == [200, 200, 200, 429]


def test_rate_limit_still_reports_sos(client):
    for _ in range(3):
        ask(client)
    response = ask(client, "он душит меня")
    assert response.status_code == 429 and response.json()["sos"] is True


def test_no_articles_means_no_llm_call(client, calls, monkeypatch):
    async def nothing(http, settings, question):
        return []

    monkeypatch.setattr(retrieval, "find_articles", nothing)
    body = ask(client).json()
    assert calls["llm"] == 0
    assert body["articles"] == [] and "юристу" in body["answer"]


def test_llm_down_is_503_with_sos(client, monkeypatch):
    async def down(http, settings, messages):
        raise llm.LlmError("timeout")

    monkeypatch.setattr(llm, "ask_llm", down)
    response = ask(client, "он угрожает ножом")
    assert response.status_code == 503 and response.json()["sos"] is True


def test_llm_rate_limit_is_503_asking_to_try_later(client, monkeypatch):
    async def busy(http, settings, messages):
        raise llm.LlmBusy("429")

    monkeypatch.setattr(llm, "ask_llm", busy)
    response = ask(client, "он угрожает ножом")
    assert response.status_code == 503 and response.json()["sos"] is True
    assert "через минуту" in response.json()["detail"]
    assert client.get("/health").status_code == 200


def test_auth_server_down_is_503(client, monkeypatch):
    async def down(http, settings, token):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(auth, "user_id_from_token", down)
    assert ask(client).status_code == 503


def test_logs_do_not_contain_texts(client, caplog):
    with caplog.at_level(logging.DEBUG):
        ask(client)
    logged = caplog.text
    assert QUESTION not in logged and "Штраф" not in logged
    assert "POST /ask 200" in logged


def test_log_has_one_line_per_request_without_provider_addresses(env, monkeypatch, caplog):
    # Here the real code calls Supabase and the LLM; only the network is replaced.
    asked = []

    def network(request):
        asked.append(request.url.host)
        if request.url.path == "/auth/v1/user":
            return httpx.Response(200, json={"id": "user-1"})
        if request.url.path == "/rest/v1/rpc/match_law_chunks":
            return httpx.Response(200, json=[{
                "law_name": "КоАП РК", "article": "73", "title": "", "text": "Текст.",
                "law_url": ARTICLE.law_url, "edition_date": None, "similarity": 0.9,
            }])
        return httpx.Response(200, json={"choices": [{"message": {"content": "Штраф по ст. 73."}}]})

    monkeypatch.setattr(retrieval, "embed", lambda question: [0.0])
    with TestClient(main.app) as c, caplog.at_level(logging.DEBUG):
        main.app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(network))
        assert ask(c).status_code == 200

    assert asked == ["example.supabase.co", "example.supabase.co", "llm.example"]
    assert "supabase" not in caplog.text and "llm.example" not in caplog.text
    # New versions of the test client log their own request through httpx2.
    lines = [r.getMessage() for r in caplog.records
             if r.levelno >= logging.INFO and r.name != "httpx2"]
    assert len(lines) == 1 and lines[0].startswith("POST /ask 200")
    # httpcore writes only for real connections, so its level is checked directly.
    assert logging.getLogger("httpcore").level == logging.WARNING


def test_invalid_body_does_not_echo_input(client):
    response = client.post("/ask", json={"q": "секрет"}, headers={"Authorization": "Bearer good"})
    assert response.status_code == 422 and "секрет" not in response.text


def test_bearer_token_parsing():
    assert auth.bearer_token("Bearer abc") == "abc"
    for bad in (None, "", "Basic abc", "Bearer "):
        with pytest.raises(auth.AuthError):
            auth.bearer_token(bad)
