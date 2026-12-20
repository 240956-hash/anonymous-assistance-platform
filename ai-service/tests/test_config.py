import pytest

from app.config import load_settings

ENV = {
    "SUPABASE_URL": "https://example.supabase.co",
    "SUPABASE_SECRET_KEY": "test-secret",
    "LLM_API_KEY": "test-llm",
    "LLM_BASE_URL": "https://llm.example/v1",
    "LLM_MODEL": "test-model",
}


@pytest.fixture
def env(monkeypatch):
    for name, value in ENV.items():
        monkeypatch.setenv(name, value)
    for name in ("MIN_SIMILARITY", "LLM_TIMEOUT_SECONDS", "LLM_FIRST_ATTEMPT_SECONDS",
                 "REWRITE_TIMEOUT_SECONDS", "ASK_TIMEOUT_SECONDS"):
        monkeypatch.delenv(name, raising=False)
    return monkeypatch


def test_provider_comes_from_three_variables(env):
    settings = load_settings()
    assert settings.llm_api_key == "test-llm"
    assert settings.llm_base_url == "https://llm.example/v1"
    assert settings.llm_model == "test-model"


def test_trailing_slash_in_base_url_is_dropped(env):
    env.setenv("LLM_BASE_URL", "https://llm.example/v1/")
    assert load_settings().llm_base_url == "https://llm.example/v1"


@pytest.mark.parametrize("name", ["LLM_API_KEY", "LLM_BASE_URL", "LLM_MODEL"])
def test_missing_variable_is_named_without_values(env, name):
    env.delenv(name)
    with pytest.raises(RuntimeError) as failure:
        load_settings()
    assert name in str(failure.value)
    assert not any(value in str(failure.value) for value in ENV.values())


def test_defaults_are_kept(env):
    settings = load_settings()
    assert settings.min_similarity == 0.75
    assert settings.llm_timeout_seconds == 10.0
    assert settings.llm_first_attempt_seconds == 6.0
    assert settings.rewrite_timeout_seconds == 2.5
    assert settings.ask_timeout_seconds == 14.0


def test_time_limits_come_from_the_environment(env):
    env.setenv("LLM_TIMEOUT_SECONDS", "20")
    env.setenv("LLM_FIRST_ATTEMPT_SECONDS", "8.5")
    env.setenv("REWRITE_TIMEOUT_SECONDS", "1.5")
    env.setenv("ASK_TIMEOUT_SECONDS", "30")
    settings = load_settings()
    assert settings.llm_timeout_seconds == 20.0
    assert settings.llm_first_attempt_seconds == 8.5
    assert settings.rewrite_timeout_seconds == 1.5
    assert settings.ask_timeout_seconds == 30.0
