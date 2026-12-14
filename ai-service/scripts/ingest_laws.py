"""Load the laws from ai-service/data into law_chunks (AAP-45).

Run from ai-service/:  python -m scripts.ingest_laws [--all]
Long articles are stored as several parts (lawbase.chunking.split_parts).
--all recomputes the vectors of every article, for example after a change in
how the passage text is built or in the embedding model.
Running it again changes nothing for articles that did not change: rows are
matched by law, article and part, and vectors are computed only for new or changed
text. Articles that disappeared from a law file are removed.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from dotenv import load_dotenv

from lawbase.chunking import load_laws
from lawbase.embeddings import embed_passages
from lawbase.store import client

DATA = Path(__file__).resolve().parent.parent / "data"
BATCH = 32


def main() -> None:
    parser = argparse.ArgumentParser(description="Load law texts into law_chunks.")
    parser.add_argument("--all", action="store_true", help="recompute vectors for every article")
    args = parser.parse_args()
    load_dotenv()
    articles = load_laws(DATA)
    if not articles:
        raise SystemExit(f"No articles found in {DATA}")
    db = client()

    parts = [part for article in articles for part in article.parts()]

    existing = {
        (row["law_name"], row["article"], row["part"]): row["content_hash"]
        for row in db.table("law_chunks").select("law_name, article, part, content_hash").execute().data
    }
    changed = [
        p for p in parts
        if args.all or existing.get((p.article.law_name, p.article.article, p.number)) != p.content_hash
    ]

    for i in range(0, len(changed), BATCH):
        batch = changed[i : i + BATCH]
        vectors = embed_passages([p.passage for p in batch])
        rows = [
            {
                "law_name": p.article.law_name,
                "law_url": p.article.law_url,
                "edition_date": p.article.edition_date.isoformat(),
                "article": p.article.article,
                "part": p.number,
                "title": p.article.title,
                "text": p.text,
                "content_hash": p.content_hash,
                "embedding": vector,
            }
            for p, vector in zip(batch, vectors)
        ]
        db.table("law_chunks").upsert(rows, on_conflict="law_name,article,part").execute()

    current = {(p.article.law_name, p.article.article, p.number) for p in parts}
    removed = [key for key in existing if key not in current]
    for law_name, article, number in removed:
        db.table("law_chunks").delete().eq("law_name", law_name).eq("article", article).eq("part", number).execute()

    print(f"Articles: {len(articles)}, parts: {len(parts)}, added or changed: {len(changed)}, removed: {len(removed)}")


if __name__ == "__main__":
    main()
