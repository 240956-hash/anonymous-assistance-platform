"""Paragraph joining and header removal in scripts/extract_ezan.py (AAP-57).

The sample imitates `pdftotext -layout` output of an ЭКБ НПА РК PDF, so the
tests need neither a PDF nor pdftotext.
"""

import pytest

from scripts.extract_ezan import articles, edition, join, paragraphs, without_header

HEADER = [
    "              Қазақстан Республикасының электронды нысандағы нормативтік құқықтық   Редакциялау күні   20.08.2026",
    "              актілердің эталонды бақылау банкі                                     Сақтау күні        13.12.2026",
    "              Эталонный контрольный банк нормативных правовых актов                 Дата редакции      20.08.2026",
    "              Республики Казахстан в электронном виде",
    "                                                                                    Дата скачивания    13.12.2026",
    "",
    "",
]

PAGE_1 = [
    "                                    Глава 1. ОБЩИЕ ПОЛОЖЕНИЯ",
    "",
    "        Статья 1. Основные понятия",
    "",
    "     1) комплекс индивидуальных социальных и психолого-",
    "педагогических мер;",
    "     2) кабинеты помощи детям – жертвам насилия –",
    "кабинеты, предназначенные для помощи детям, потерпевшим от",
    "",
    "QR-код содержит данные ЭЦП должностного лица РГП на ПХВ «ИЗПИ»            QR-код содержит ссылку на",
    "                                                                      данный документ в ЭКБ НПА РК",
]

PAGE_2 = [
    "насилия;",
    "      Сноска. Статья 1 с изменениями, внесенными Законом РК от 15.04.2024 № 72-",
    "VIII (вводится в действие по истечении шестидесяти календарных дней).",
    "",
    "  Статья 2. Принуждение к изъятию или незаконное изъятие органов и",
    "                           тканей человека",
    "",
    "     Текст статьи   2.",
    "",
    "       Статья 3. Побои",
    "",
    "      Сноска. Статья 3 исключена Законом РК от 03.07.2017 № 84-VI.",
    "",
    "                                    Глава 2. МЕРЫ",
    "",
    "Статья 4. Защитное предписание",
    "",
    "     Текст статьи 4.",
]

LAYOUT = "\f".join("\n".join(HEADER + page) for page in (PAGE_1, PAGE_2))


def test_removes_page_header_and_qr_lines():
    lines = without_header(LAYOUT)
    text = "\n".join(lines)
    for header_text in ("Редакциялау", "Дата редакции", "Эталонный контрольный банк", "электронном виде",
                        "Дата скачивания", "QR-код", "ЭКБ НПА РК"):
        assert header_text not in text
    assert "насилия;" in lines
    assert "\f" not in text


def test_joins_paragraphs_across_lines_and_pages():
    found = articles(paragraphs(without_header(LAYOUT)))
    assert found == {
        "1": {
            "heading": "Статья 1. Основные понятия",
            "body": [
                "1) комплекс индивидуальных социальных и психолого-педагогических мер;",
                "2) кабинеты помощи детям – жертвам насилия – кабинеты, предназначенные для помощи детям, "
                "потерпевшим от насилия;",
            ],
        },
        "2": {
            "heading": "Статья 2. Принуждение к изъятию или незаконное изъятие органов и тканей человека",
            "body": ["Текст статьи 2."],
        },
        # Only a footnote is left of an excluded article.
        "3": {"heading": "Статья 3. Побои", "body": []},
        "4": {"heading": "Статья 4. Защитное предписание", "body": ["Текст статьи 4."]},
    }


def test_drops_footnotes_and_chapter_headings():
    found = articles(paragraphs(without_header(LAYOUT)))
    text = "\n".join(p for a in found.values() for p in [a["heading"], *a["body"]])
    assert "Сноска" not in text
    assert "Глава" not in text


def test_join_keeps_hyphen_at_line_end_and_spaces_dashes():
    assert join("психолого-", "педагогических") == "психолого-педагогических"
    assert join("№ 212-", "VII") == "№ 212-VII"
    assert join("насилия –", "кабинеты") == "насилия – кабинеты"
    assert join("здоровью -", "наказывается") == "здоровью - наказывается"
    assert join("потерпевшим от", "насилия;") == "потерпевшим от насилия;"


def test_reads_edition_from_page_header():
    assert edition(LAYOUT) == "2026-08-20"
    with pytest.raises(SystemExit):
        edition(LAYOUT.replace("Дата редакции      20.08.2026", "Дата редакции      01.09.2026", 1))
    with pytest.raises(SystemExit):
        edition("Статья 1. Без шапки")


def test_rejects_duplicate_article():
    with pytest.raises(SystemExit):
        articles(paragraphs(without_header(LAYOUT + "\n       Статья 4. Ещё раз\n     Текст.")))
