"""Split a law text into articles (AAP-45).

A law file in ai-service/data starts with three header lines, then the text
copied from adilet.zan.kz:

    # law: Закон Республики Казахстан «О профилактике бытового насилия»
    # url: https://adilet.zan.kz/rus/docs/...
    # edition: 2024-06-15

Every article starts on its own line with «Статья N.» (N may be 73 or 109-1).
Text before the first article (preamble, chapter headings) is not stored.
Long articles are split into parts of whole paragraphs (split_parts), because
the embedding model reads only about 512 tokens of a passage.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

ARTICLE_START = re.compile(r"^\s*Статья\s+(\d+(?:-\d+)?)\.\s*(.*)$", re.MULTILINE)
HEADER = re.compile(r"^#\s*(law|url|edition):\s*(.+?)\s*$")
CHAPTER_LINE = re.compile(r"^\s*(Глава|Раздел|Параграф)\s+\d+", re.IGNORECASE)

# About 512 tokens of the e5 model for Russian legal text, with room for the
# title that is added to every part.
MAX_PART_CHARS = 1000


@dataclass(frozen=True)
class Article:
    law_name: str
    law_url: str
    edition_date: date
    article: str
    title: str
    text: str

    @property
    def content_hash(self) -> str:
        key = "\n".join([self.law_name, self.article, self.edition_date.isoformat(), self.title, self.text])
        return hashlib.sha256(key.encode("utf-8")).hexdigest()

    def parts(self, max_chars: int = MAX_PART_CHARS) -> list["Part"]:
        texts = split_parts(self.text, max_chars)
        return [Part(self, number, text) for number, text in enumerate(texts, start=1)]


@dataclass(frozen=True)
class Part:
    """One stored row of law_chunks: a piece of an article of whole paragraphs."""

    article: Article
    number: int
    text: str

    @property
    def passage(self) -> str:
        """Text the vector is computed from: the article title and this part.
        Adding the law name and article number made the search worse (7 of 13
        control questions instead of 8): questions about marriage were pulled
        towards every article of the marriage code."""
        return f"{self.article.title}\n{self.text}"

    @property
    def content_hash(self) -> str:
        key = "\n".join([self.article.content_hash, str(self.number), self.text])
        return hashlib.sha256(key.encode("utf-8")).hexdigest()


def split_parts(text: str, max_chars: int = MAX_PART_CHARS) -> list[str]:
    """Group paragraphs into parts of at most max_chars. A paragraph is never
    cut; one longer than max_chars becomes a part of its own."""
    parts: list[str] = []
    current: list[str] = []
    size = 0
    for paragraph in text.split("\n"):
        if current and size + len(paragraph) + 1 > max_chars:
            parts.append("\n".join(current))
            current, size = [], 0
        current.append(paragraph)
        size += len(paragraph) + 1
    if current:
        parts.append("\n".join(current))
    return parts


def parse_law(raw: str) -> list[Article]:
    header: dict[str, str] = {}
    body_lines: list[str] = []
    for line in raw.splitlines():
        match = HEADER.match(line)
        if match and not body_lines:
            header[match.group(1)] = match.group(2)
        else:
            body_lines.append(line)
    missing = {"law", "url", "edition"} - header.keys()
    if missing:
        raise ValueError(f"missing header lines: {', '.join(sorted(missing))}")
    if not header["url"].startswith("https://adilet.zan.kz/"):
        raise ValueError("url must point to adilet.zan.kz")
    edition = date.fromisoformat(header["edition"])

    body = "\n".join(body_lines)
    starts = list(ARTICLE_START.finditer(body))
    articles: list[Article] = []
    seen: set[str] = set()
    for i, start in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else len(body)
        lines = body[start.end():end].strip().splitlines()
        # A chapter heading between two articles belongs to neither of them.
        text = "\n".join(l for l in lines if not CHAPTER_LINE.match(l)).strip()
        number = start.group(1)
        if number in seen:
            raise ValueError(f"article {number} appears twice")
        seen.add(number)
        articles.append(
            Article(
                law_name=header["law"],
                law_url=header["url"],
                edition_date=edition,
                article=number,
                title=start.group(2).strip(),
                text=text or start.group(2).strip(),
            )
        )
    return articles


def load_laws(folder: Path) -> list[Article]:
    articles: list[Article] = []
    for path in sorted(folder.glob("*.txt")):
        articles.extend(parse_law(path.read_text(encoding="utf-8")))
    return articles
