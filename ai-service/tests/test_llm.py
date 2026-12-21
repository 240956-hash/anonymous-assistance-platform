import asyncio
import json
import time
from dataclasses import replace

import httpx
import pytest

from app import llm
from app.config import Settings
from app.llm import (REWRITE_PROMPT, SYSTEM_PROMPT, LlmBusy, LlmError, ask_llm, build_messages,
                     rewrite_question)
from app.retrieval import Article

SETTINGS = Settings(
    supabase_url="https://example.supabase.co",
    supabase_secret_key="test-secret",
    llm_api_key="test-llm",
    llm_base_url="https://llm.example/v1",
    llm_model="test-model",
)
MESSAGES = [{"role": "user", "content": "?"}]

ARTICLE = Article(
    law_name="Кодекс РК об административных правонарушениях",
    article="73",
    title="Противоправные действия в сфере семейно-бытовых отношений",
    text="Текст статьи.",
    law_url="https://adilet.zan.kz/rus/docs/K1400000235",
    edition_date="2026-01-01",
    similarity=0.9,
)


def test_prompt_limits_answer_to_given_articles():
    assert "только по статьям" in SYSTEM_PROMPT
    assert "ст. <номер>" in SYSTEM_PROMPT


def test_messages_hold_only_question_and_articles():
    messages = build_messages("Что грозит за побои?", [ARTICLE])
    assert [m["role"] for m in messages] == ["system", "user"]
    user = messages[1]["content"]
    assert "статья 73" in user
    assert "<question>\nЧто грозит за побои?\n</question>" in user
    assert "user" not in user.lower().replace("<question>", "")


def test_long_article_text_is_cut():
    long_article = Article(**{**ARTICLE.__dict__, "text": "а" * 10_000})
    assert len(build_messages("?", [long_article])[1]["content"]) < 5_000


def reply(content):
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def run_llm(handler, settings=SETTINGS):
    """Call ask_llm with the provider replaced by handler, without network."""

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            return await ask_llm(http, settings, MESSAGES)

    return asyncio.run(run())


def test_request_uses_the_configured_provider():
    sent = []

    def provider(request):
        sent.append(request)
        return reply(" Ответ. ")

    assert run_llm(provider) == "Ответ."
    assert str(sent[0].url) == "https://llm.example/v1/chat/completions"
    assert sent[0].headers["Authorization"] == "Bearer test-llm"
    body = json.loads(sent[0].content)
    assert body["model"] == "test-model" and body["messages"] == MESSAGES


@pytest.mark.parametrize("response", [
    httpx.Response(402, json={"message": "no budget"}),
    httpx.Response(500, text="oops"),
    httpx.Response(200, text="not json"),
    httpx.Response(200, json=["unexpected"]),
    reply(""),
    reply(None),
    reply([{"type": "text", "text": "parts instead of a string"}]),
])
def test_unusable_answer_is_llm_error(response):
    with pytest.raises(LlmError):
        run_llm(lambda request: response)


class Clock:
    """Time for ask_llm that moves only when a test moves it."""

    def __init__(self):
        self.now = 100.0
        self.pauses = []

    async def sleep(self, seconds):
        self.pauses.append(seconds)
        self.now += seconds


@pytest.fixture
def clock(monkeypatch):
    fake = Clock()
    monkeypatch.setattr(llm, "monotonic", lambda: fake.now)
    monkeypatch.setattr(llm.asyncio, "sleep", fake.sleep)
    return fake


class Provider:
    """Plays the steps in order: TIMEOUT, or (seconds until the answer, answer)."""

    def __init__(self, clock, *steps):
        self.clock = clock
        self.steps = list(steps)
        self.limits = []  # seconds that each request was allowed to take

    def __call__(self, request):
        limit = request.extensions["timeout"]["read"]
        self.limits.append(limit)
        step = self.steps.pop(0)
        if step is TIMEOUT:
            self.clock.now += limit
            raise httpx.ReadTimeout("slow")
        seconds, response = step
        self.clock.now += seconds
        return response


TIMEOUT = object()


def test_timeout_is_repeated_once_in_the_rest_of_the_budget(clock):
    provider = Provider(clock, TIMEOUT, (1, reply("Ответ.")))

    assert run_llm(provider) == "Ответ."
    assert provider.limits == [6, 4]
    assert clock.pauses == []


def test_two_timeouts_are_llm_error_within_the_budget(clock):
    provider = Provider(clock, TIMEOUT, TIMEOUT)

    with pytest.raises(LlmError) as failure:
        run_llm(provider)
    assert not isinstance(failure.value, LlmBusy)
    assert provider.limits == [6, 4]
    assert clock.now == 100 + SETTINGS.llm_timeout_seconds


@pytest.mark.parametrize("status", [429, 503])
def test_refusal_and_then_timeout_is_busy_within_the_budget(clock, status):
    provider = Provider(clock, (1, httpx.Response(status)), TIMEOUT)

    with pytest.raises(LlmBusy):
        run_llm(provider)
    assert provider.limits == [6, 7]  # 10 - 1 s of the answer - 2 s of the pause
    assert clock.now == 100 + SETTINGS.llm_timeout_seconds


def test_timeout_and_then_refusal_is_busy_without_a_third_request(clock):
    provider = Provider(clock, TIMEOUT, (1, httpx.Response(503)))

    with pytest.raises(LlmBusy):
        run_llm(provider)
    assert len(provider.limits) == 2 and clock.pauses == []


@pytest.mark.parametrize("seconds, requests", [(3.0, 2), (3.1, 1)])
def test_refusal_is_repeated_only_if_three_seconds_are_left(clock, seconds, requests):
    # With a budget of 8 s and a pause of 2 s the repeat gets 6 s minus seconds.
    settings = replace(SETTINGS, llm_timeout_seconds=8.0)
    provider = Provider(clock, (seconds, httpx.Response(503)), (0, httpx.Response(503)))

    with pytest.raises(LlmBusy):
        run_llm(provider, settings)
    assert len(provider.limits) == requests
    assert len(clock.pauses) == requests - 1  # the error comes at once, without a pause


def test_first_attempt_never_gets_more_than_the_budget(clock):
    provider = Provider(clock, TIMEOUT)

    with pytest.raises(LlmError):
        run_llm(provider, replace(SETTINGS, llm_timeout_seconds=5.0))
    assert provider.limits == [5]


def test_hanging_provider_is_cut_off_in_real_time(monkeypatch):
    # The mock ignores the httpx timeout, as does a provider that keeps sending
    # a few bytes, so only the limit on the whole attempt can stop it.
    monkeypatch.setattr(llm, "MIN_RETRY_SECONDS", 0.05)
    sent = []

    async def provider(request):
        sent.append(request)
        await asyncio.sleep(30)

    started = time.monotonic()
    with pytest.raises(LlmError):
        run_llm(provider, replace(SETTINGS, llm_timeout_seconds=0.3, llm_first_attempt_seconds=0.1))
    assert len(sent) == 2
    assert 0.25 < time.monotonic() - started < 2


@pytest.mark.parametrize("status", [429, 503])
def test_busy_provider_is_asked_once_more_after_a_pause(clock, status):
    responses = [httpx.Response(status), reply("Ответ.")]

    assert run_llm(lambda request: responses.pop(0)) == "Ответ."
    assert clock.pauses == [llm.RETRY_PAUSE_SECONDS]


@pytest.mark.parametrize("statuses", [(429, 429), (503, 503), (429, 503), (503, 429)])
def test_second_refusal_is_busy_without_more_retries(clock, statuses):
    sent = []

    def provider(request):
        sent.append(request)
        return httpx.Response(statuses[len(sent) - 1])

    with pytest.raises(LlmBusy):
        run_llm(provider)
    assert len(sent) == 2


def test_other_errors_are_not_repeated(clock):
    sent = []

    def provider(request):
        sent.append(request)
        return httpx.Response(500)

    with pytest.raises(LlmError) as failure:
        run_llm(provider)
    assert len(sent) == 1 and not isinstance(failure.value, LlmBusy)


def run_rewrite(handler, settings=SETTINGS):
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            return await rewrite_question(http, settings, "Он забрал мой паспорт")

    return asyncio.run(run())


def test_rewriting_sends_only_the_prompt_and_the_question():
    sent = []

    def provider(request):
        sent.append(request)
        return reply(" Изъятие документов;\nсамоуправство ")

    assert run_rewrite(provider) == "Изъятие документов; самоуправство"
    body = json.loads(sent[0].content)
    assert set(body) == {"model", "messages", "temperature", "max_tokens"}
    assert body["messages"] == [
        {"role": "system", "content": REWRITE_PROMPT},
        {"role": "user", "content": "<question>\nОн забрал мой паспорт\n</question>"},
    ]


def test_long_rewriting_is_cut():
    assert len(run_rewrite(lambda request: reply("а" * 5_000))) == llm.MAX_REWRITTEN_CHARS


def test_rewriting_gets_its_own_short_limit(clock):
    provider = Provider(clock, TIMEOUT)

    assert run_rewrite(provider) is None
    assert provider.limits == [SETTINGS.rewrite_timeout_seconds]


def test_rewriting_survives_a_lost_connection():
    def provider(request):
        raise httpx.ConnectError("down")

    assert run_rewrite(provider) is None


def test_rewrite_prompt_is_not_fitted_to_the_control_questions():
    # Terms of the articles that the search missed must come from the model.
    for hint in ("сталкинг", "преследован", "принуждение", "вступлени", "истязан", "побо", "прожива"):
        assert hint not in REWRITE_PROMPT.lower()
