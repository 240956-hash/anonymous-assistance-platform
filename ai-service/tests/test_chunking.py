from datetime import date

import pytest

from lawbase.chunking import parse_law, split_parts

SAMPLE = """# law: Тестовый закон
# url: https://adilet.zan.kz/rus/docs/Z0000000
# edition: 2024-06-15
Глава 1. Общие положения
Статья 1. Основные понятия
Первый текст.
Второй абзац.
Статья 2. Цель
Текст статьи 2.
Глава 2. Меры
Статья 109-1. Систематическое причинение побоев
Текст статьи 109-1.
"""


def test_splits_articles_with_titles_and_numbers():
    articles = parse_law(SAMPLE)
    assert [a.article for a in articles] == ["1", "2", "109-1"]
    assert articles[0].title == "Основные понятия"
    assert articles[0].text == "Первый текст.\nВторой абзац."
    assert articles[1].text == "Текст статьи 2."  # chapter heading dropped
    assert articles[2].edition_date == date(2024, 6, 15)


def test_hash_changes_with_text_and_edition():
    a = parse_law(SAMPLE)[0]
    b = parse_law(SAMPLE.replace("Первый текст.", "Новый текст."))[0]
    c = parse_law(SAMPLE.replace("2024-06-15", "2025-01-01"))[0]
    assert a.content_hash != b.content_hash != c.content_hash
    assert a.content_hash == parse_law(SAMPLE)[0].content_hash


def test_rejects_missing_header_and_foreign_url():
    with pytest.raises(ValueError):
        parse_law(SAMPLE.replace("# edition: 2024-06-15\n", ""))
    with pytest.raises(ValueError):
        parse_law(SAMPLE.replace("https://adilet.zan.kz/rus/docs/Z0000000", "https://example.com/x"))


def test_rejects_duplicate_article():
    with pytest.raises(ValueError):
        parse_law(SAMPLE + "Статья 2. Ещё раз\nТекст.\n")


RAW_109_1 = (
    "# law: Уголовный кодекс Республики Казахстан\n"
    "# url: https://adilet.zan.kz/rus/docs/K1400000226\n"
    "# edition: 2026-08-20\n"
    "Статья 109-1. Побои\n"
    "1. Нанесение побоев.\n"
)


def test_short_article_is_one_part_with_title():
    (article,) = parse_law(RAW_109_1)
    (part,) = article.parts()
    assert part.number == 1
    assert part.passage == "Побои\n1. Нанесение побоев."


def test_long_text_is_split_by_whole_paragraphs():
    paragraphs = [f"{i}. " + "слово " * 30 for i in range(1, 11)]
    parts = split_parts("\n".join(paragraphs), max_chars=400)
    assert len(parts) > 1
    assert all(len(p) <= 400 for p in parts)
    assert "\n".join(parts).split("\n") == paragraphs


def test_paragraph_longer_than_limit_is_kept_whole():
    long_paragraph = "а" * 50
    assert split_parts("начало\n" + long_paragraph + "\nконец", max_chars=20) == ["начало", long_paragraph, "конец"]


def test_part_hash_changes_with_text():
    (article,) = parse_law(RAW_109_1)
    (article2,) = parse_law(RAW_109_1.replace("побоев.", "побоев!"))
    assert article.parts()[0].content_hash != article2.parts()[0].content_hash
