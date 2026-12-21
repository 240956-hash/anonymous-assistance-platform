import asyncio
import json
import logging
import time
from dataclasses import replace

import httpx
import pytest
from fastapi.testclient import TestClient

from app import auth, llm, main, prompts, retrieval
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

    async def fake_find(http, settings, question, rewrite=None):
        return [ARTICLE]

    async def fake_llm(http, settings, messages):
        calls["llm"] += 1
        calls["messages"] = messages
        return "Штраф по ст. 73 КоАП РК."

    monkeypatch.setattr(auth, "user_id_from_token", fake_user)
    monkeypatch.setattr(retrieval, "find_articles", fake_find)
    async def built_in_prompts(http, settings):
        return prompts.BUILT_IN

    monkeypatch.setattr(llm, "ask_llm", fake_llm)
    monkeypatch.setattr(prompts, "fetch", built_in_prompts)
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
    async def nothing(http, settings, question, rewrite=None):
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


REWRITTEN = "Административная ответственность; семейно-бытовые отношения"
prompts_module = prompts  # the name prompts is also a Network argument


class Network:
    """Everything outside the service, with a delay in seconds for each part."""

    def __init__(self, auth=0.0, search=0.0, rewrite=0.0, answer=0.0, prompts=0.0,
                 stored=None):
        self.delays = {"auth": auth, "search": search, "rewrite": rewrite, "answer": answer,
                       "prompts": prompts}
        # The settings table holds the built-in prompts until the admin changes them.
        self.stored = stored or {prompts_module.SYSTEM_KEY: llm.SYSTEM_PROMPT,
                                 prompts_module.REWRITE_KEY: llm.REWRITE_PROMPT}
        self.asked = []
        self.llm_bodies = []

    async def __call__(self, request):
        if request.url.path == "/auth/v1/user":
            part, body = "auth", {"id": "user-1"}
        elif request.url.path == "/rest/v1/settings":
            part, body = "prompts", [{"key": k, "value": v} for k, v in self.stored.items()]
        elif request.url.path == "/rest/v1/rpc/match_law_chunks":
            part, body = "search", [{
                "law_name": "КоАП РК", "article": "73", "title": "", "text": "Текст.",
                "law_url": ARTICLE.law_url, "edition_date": None, "similarity": 0.9,
            }]
        else:
            sent = json.loads(request.content)
            self.llm_bodies.append(sent)
            rewriting = sent["messages"][0]["content"] == self.stored[prompts_module.REWRITE_KEY]
            part = "rewrite" if rewriting else "answer"
            body = {"choices": [{"message": {"content": REWRITTEN if rewriting else "Штраф по ст. 73."}}]}
        self.asked.append(part)
        await asyncio.sleep(self.delays[part])
        return httpx.Response(200, json=body)


@pytest.fixture
def real_client(env, monkeypatch):
    """The whole service with only the network and the embedding model replaced."""
    monkeypatch.setattr(retrieval, "embed", lambda question: [0.0])

    def start(network):
        main.app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(network))
        return c

    with TestClient(main.app) as c:
        yield start


def test_log_has_one_line_per_request_without_provider_addresses(real_client, caplog):
    network = Network()
    with caplog.at_level(logging.DEBUG):
        assert ask(real_client(network)).status_code == 200

    assert sorted(network.asked) == ["answer", "auth", "prompts", "rewrite", "search", "search"]
    assert "supabase" not in caplog.text and "llm.example" not in caplog.text
    # New versions of the test client log their own request through httpx2.
    lines = [r.getMessage() for r in caplog.records
             if r.levelno >= logging.INFO and r.name != "httpx2"]
    assert len(lines) == 1 and lines[0].startswith("POST /ask 200")
    # httpcore writes only for real connections, so its level is checked directly.
    assert logging.getLogger("httpcore").level == logging.WARNING


@pytest.mark.parametrize("delays", [{}, {"rewrite": 5}, {"answer": 5}])
def test_neither_question_nor_rewriting_is_logged(real_client, monkeypatch, caplog, delays):
    monkeypatch.setattr(main.app.state, "settings", replace(
        main.app.state.settings, rewrite_timeout_seconds=0.1, ask_timeout_seconds=0.5))
    with caplog.at_level(logging.DEBUG):
        ask(real_client(Network(**delays)))

    assert "POST /ask" in caplog.text
    assert QUESTION not in caplog.text and REWRITTEN not in caplog.text


def test_provider_gets_the_question_without_user_data(real_client):
    network = Network()
    ask(real_client(network))

    assert len(network.llm_bodies) == 2
    for body in network.llm_bodies:
        sent = json.dumps(body, ensure_ascii=False)
        assert QUESTION in sent and "user-1" not in sent and "good" not in sent
    # The answer is given to the question itself, not to its rewriting.
    assert REWRITTEN not in json.dumps(network.llm_bodies, ensure_ascii=False)


def test_sos_is_decided_by_the_question_itself(client, monkeypatch):
    checked = []
    monkeypatch.setattr(main, "needs_sos", lambda text: checked.append(text) or False)
    ask(client)
    assert checked == [QUESTION]


@pytest.mark.parametrize("delays, status", [
    ({"rewrite": 5}, 200),
    ({"auth": 5}, 503),
    ({"search": 5}, 503),
    ({"answer": 5}, 503),
    ({"auth": 0.2, "search": 0.2, "rewrite": 5, "answer": 5}, 503),
])
def test_ask_never_takes_longer_than_its_budget(real_client, monkeypatch, delays, status):
    monkeypatch.setattr(main.app.state, "settings", replace(
        main.app.state.settings, rewrite_timeout_seconds=0.2, ask_timeout_seconds=0.8))
    started = time.monotonic()
    response = ask(real_client(Network(**delays)), "он угрожает ножом")

    assert time.monotonic() - started < 1.3
    assert response.status_code == status
    if "auth" not in delays or delays["auth"] < 1:
        assert response.json()["sos"] is True


def test_answer_gets_only_the_time_that_is_left(client, monkeypatch):
    given = []

    async def slow_find(http, settings, question, rewrite=None):
        await asyncio.sleep(0.3)
        return [ARTICLE]

    async def fake_llm(http, settings, messages):
        given.append(settings.llm_timeout_seconds)
        return "Ответ."

    monkeypatch.setattr(retrieval, "find_articles", slow_find)
    monkeypatch.setattr(llm, "ask_llm", fake_llm)
    monkeypatch.setattr(main.app.state, "settings", replace(main.app.state.settings, ask_timeout_seconds=5.0))
    assert ask(client).status_code == 200
    assert 4.0 < given[0] <= 4.7


def test_default_parts_fit_into_fifteen_seconds(client):
    settings = main.app.state.settings
    assert settings.ask_timeout_seconds < 15
    assert settings.rewrite_timeout_seconds < retrieval.REWRITTEN_SEARCH_SECONDS
    assert retrieval.REWRITTEN_SEARCH_SECONDS + settings.llm_timeout_seconds <= settings.ask_timeout_seconds


def test_invalid_body_does_not_echo_input(client):
    response = client.post("/ask", json={"q": "секрет"}, headers={"Authorization": "Bearer good"})
    assert response.status_code == 422 and "секрет" not in response.text


def test_bearer_token_parsing():
    assert auth.bearer_token("Bearer abc") == "abc"
    for bad in (None, "", "Basic abc", "Bearer "):
        with pytest.raises(auth.AuthError):
            auth.bearer_token(bad)


def test_answer_and_rewriting_use_the_prompts_from_the_database(real_client):
    stored = {prompts.SYSTEM_KEY: "Ответ из базы.", prompts.REWRITE_KEY: "Термины из базы."}
    network = Network(stored=stored)
    assert ask(real_client(network)).status_code == 200

    systems = sorted(body["messages"][0]["content"] for body in network.llm_bodies)
    assert systems == ["Ответ из базы.", "Термины из базы."]


def test_prompts_are_read_once_for_several_questions(real_client):
    network = Network()
    c = real_client(network)
    for _ in range(3):
        assert ask(c).status_code == 200
    assert network.asked.count("prompts") == 1


def test_database_without_prompts_leaves_the_built_in_ones(real_client, caplog):
    class NoSettings(Network):
        async def __call__(self, request):
            if request.url.path == "/rest/v1/settings":
                return httpx.Response(503, json={"message": "down"})
            return await super().__call__(request)

    network = NoSettings()
    with caplog.at_level(logging.DEBUG):
        assert ask(real_client(network)).status_code == 200

    systems = {body["messages"][0]["content"] for body in network.llm_bodies}
    assert systems == {llm.SYSTEM_PROMPT, llm.REWRITE_PROMPT}
    assert QUESTION not in caplog.text and "built-in" in caplog.text


def test_slow_prompts_leave_the_question_its_time(real_client, monkeypatch):
    monkeypatch.setattr(prompts, "FETCH_SECONDS", 0.1)
    started = time.monotonic()
    response = ask(real_client(Network(prompts=5)))
    assert response.status_code == 200 and time.monotonic() - started < 1.0
