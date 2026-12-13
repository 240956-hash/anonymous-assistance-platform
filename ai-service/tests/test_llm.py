from app.llm import SYSTEM_PROMPT, build_messages
from app.retrieval import Article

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
