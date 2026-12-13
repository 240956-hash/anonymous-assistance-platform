"""Build the law files in data/ from PDF files of ЭКБ НПА РК (AAP-57).

Run from ai-service/:  python -m scripts.extract_ezan PDF_DIR
PDF_DIR holds the Russian PDFs downloaded from ЭКБ НПА РК, named by their code
on adilet.zan.kz (Z2500000245.pdf, K1400000226.pdf, ...). Needs pdftotext
(poppler). The PDFs are not kept in the repository.

The wording is not edited: the script removes the header repeated on every
page and the footnotes («Сноска. ...»), joins the lines of each paragraph and
keeps only the articles listed in LAWS. Every paragraph is then compared with
a second extraction (pdftotext -raw); any difference stops the run.
"""

from __future__ import annotations

import argparse
import re
import subprocess
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"

LAWS = [
    {
        "code": "Z2500000245",
        "file": "law_on_offence_prevention.txt",
        "law": "Закон Республики Казахстан «О профилактике правонарушений»",
        "articles": ["1", "10", "11", "37", "48", "51", "52", "60", "61", "69", "71", "72"],
    },
    {
        "code": "K1400000226",
        "file": "criminal_code.txt",
        "law": "Уголовный кодекс Республики Казахстан",
        "articles": ["106", "107", "108-1", "109-1", "110", "115", "115-1", "120", "121", "125", "125-1", "126"],
    },
    {
        "code": "K1400000235",
        "file": "administrative_offences_code.txt",
        "law": "Кодекс Республики Казахстан об административных правонарушениях",
        "articles": ["54", "73", "461", "669"],
    },
    {
        "code": "K1100000518",
        "file": "marriage_and_family_code.txt",
        "law": "Кодекс Республики Казахстан «О браке (супружестве) и семье»",
        "articles": [
            "16", "17", "18", "19", "20", "21", "22", "23", "24",
            "75", "76", "77", "78", "79", "80", "81", "82",
            "138", "139", "140", "141", "142", "143", "144",
            "147", "148", "149", "150",
            "163", "164", "169", "171",
        ],
    },
]

# The header printed on every page of an ЭКБ PDF, line by line.
HEADER_PREFIXES = (
    "Қазақстан Республикасының электронды нысандағы",
    "актілердің эталонды бақылау банкі",
    "Эталонный контрольный банк нормативных правовых актов",
    "Редакциялау күні",
    "Сақтау күні",
    "Дата редакции",
    "Дата скачивания",
    "QR-код содержит",
)
HEADER_EXACT = ("Республики Казахстан в электронном виде", "данный документ в ЭКБ НПА РК")

EDITION = re.compile(r"Дата редакции\s+(\d\d)\.(\d\d)\.(\d{4})")
ARTICLE = re.compile(r"^Статья\s+(\d+(?:-\d+)?)\.\s*(.*)$")
STRUCTURE = re.compile(r"^(РАЗДЕЛ|Раздел|ГЛАВА|Глава|ПАРАГРАФ|Параграф)\s+\d+|^(ОБЩАЯ|ОСОБЕННАЯ) ЧАСТЬ$")
SIGNATURE = re.compile(r"^Президент$|^Президент\s+Республики Казахстан")


def pdftotext(pdf: Path, mode: str) -> str:
    result = subprocess.run(
        ["pdftotext", mode, "-enc", "UTF-8", str(pdf), "-"], capture_output=True, text=True, check=True
    )
    return result.stdout


def edition(layout: str) -> str:
    dates = {f"{y}-{m}-{d}" for d, m, y in EDITION.findall(layout)}
    if len(dates) != 1:
        raise SystemExit(f"expected one edition date in the page headers, found {sorted(dates)}")
    return dates.pop()


def without_header(text: str) -> list[str]:
    lines = []
    for line in text.replace("\f", "\n").split("\n"):
        s = line.strip()
        if s.startswith(HEADER_PREFIXES) or s in HEADER_EXACT:
            continue
        lines.append(line.rstrip())
    return lines


def join(text: str, nxt: str) -> str:
    # A hyphen at the end of a line belongs to the word («психолого-» +
    # «педагогических», «212-» + «VII»): keep it and add no space.
    if text.endswith("-") and not text.endswith(" -"):
        return text + nxt
    return text + " " + nxt


def paragraphs(lines: list[str]) -> list[dict]:
    """A paragraph starts on an indented line and goes on over the lines at
    column 0, also across page breaks. An article or structure heading always
    starts a new paragraph; a centred heading that wraps goes on over indented
    lines until the first blank line."""
    paras: list[dict] = []
    heading_open = False
    for line in lines:
        if not line.strip():
            heading_open = False
            continue
        indented = line.startswith(" ")
        s = re.sub(r" {2,}", " ", line.strip())
        if ARTICLE.match(s) or (indented and STRUCTURE.match(s)):
            paras.append({"kind": "article" if ARTICLE.match(s) else "structure", "text": s})
            heading_open = True
        elif heading_open and indented:
            paras[-1]["text"] = join(paras[-1]["text"], s)
        elif indented or not paras:
            paras.append({"kind": "signature" if SIGNATURE.match(s) else "body", "text": s})
            heading_open = False
        else:
            paras[-1]["text"] = join(paras[-1]["text"], s)
    return paras


def articles(paras: list[dict]) -> dict[str, dict]:
    """Group paragraphs into articles. An article ends at the next article,
    structure heading or signature; footnotes are dropped."""
    found: dict[str, dict] = {}
    current = None
    for p in paras:
        if p["kind"] == "article":
            number = ARTICLE.match(p["text"]).group(1)
            if number in found:
                raise SystemExit(f"article {number} appears twice")
            current = found[number] = {"heading": p["text"], "body": []}
        elif p["kind"] in ("structure", "signature"):
            current = None
        elif current is not None and not p["text"].startswith("Сноска."):
            current["body"].append(p["text"])
    return found


def check(paragraph: str, raw_squashed: str, raw_words: set[str]) -> None:
    """The paragraph must appear in the -raw extraction letter for letter, and
    every word in it must be a word there."""
    if re.sub(r"\s", "", paragraph) not in raw_squashed:
        raise SystemExit(f"paragraph differs from the -raw extraction: {paragraph[:80]}")
    for word in paragraph.split():
        if word not in raw_words:
            raise SystemExit(f"word {word!r} is not in the -raw extraction: {paragraph[:80]}")


def build(law: dict, pdf: Path) -> tuple[str, str]:
    layout = pdftotext(pdf, "-layout")
    raw_lines = without_header(pdftotext(pdf, "-raw"))
    raw_squashed = re.sub(r"\s", "", "\n".join(raw_lines))
    raw_words: set[str] = set()
    for line, nxt in zip(raw_lines, raw_lines[1:] + [""]):
        words, next_words = line.split(), nxt.split()
        raw_words.update(words)
        if words and next_words and words[-1].endswith("-"):
            raw_words.add(words[-1] + next_words[0])

    date = edition(layout)
    found = articles(paragraphs(without_header(layout)))
    out = [f"# law: {law['law']}", f"# url: https://adilet.zan.kz/rus/docs/{law['code']}", f"# edition: {date}"]
    for number in law["articles"]:
        article = found.get(number)
        if article is None:
            raise SystemExit(f"{law['code']}: article {number} not found")
        if not article["body"]:
            raise SystemExit(f"{law['code']}: article {number} has no text (excluded?)")
        for paragraph in [article["heading"], *article["body"]]:
            check(paragraph, raw_squashed, raw_words)
            out.append(paragraph)
    return "\n".join(out) + "\n", date


def main() -> None:
    parser = argparse.ArgumentParser(description="Build data/*.txt from ЭКБ НПА РК PDF files.")
    parser.add_argument("pdf_dir", type=Path, help="folder with <code>.pdf files")
    parser.add_argument("--out", type=Path, default=DATA, help="output folder (default: data/)")
    args = parser.parse_args()

    for law in LAWS:
        pdf = args.pdf_dir / f"{law['code']}.pdf"
        if not pdf.is_file():
            raise SystemExit(f"missing {pdf}")
        text, date = build(law, pdf)
        (args.out / law["file"]).write_text(text, encoding="utf-8")
        print(f"{law['file']}: {len(law['articles'])} articles, edition {date}")


if __name__ == "__main__":
    main()
