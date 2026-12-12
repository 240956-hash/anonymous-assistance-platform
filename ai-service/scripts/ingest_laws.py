"""Load the laws from ai-service/data into law_chunks (AAP-45).

Run from ai-service/:  python -m scripts.ingest_laws
Running it again changes nothing for articles that did not change: rows are
matched by law and article, and vectors are computed only for new or changed
text. Articles that disappeared from a law file are removed.
"""

from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv

from lawbase.chunking import load_laws
from lawbase.embeddings import embed_passages
from lawbase.store import client

DATA = Path(__file__).resolve().parent.parent / "data"
BATCH = 32


def main() -> None:
    load_dotenv()
    articles = load_laws(DATA)
    if not articles:
        raise SystemExit(f"No articles found in {DATA}")
    db = client()

    existing = {
        (row["law_name"], row["article"]): row["content_hash"]
        for row in db.table("law_chunks").select("law_name, article, content_hash").execute().data
    }
    changed = [a for a in articles if existing.get((a.law_name, a.article)) != a.content_hash]

    for i in range(0, len(changed), BATCH):
        batch = changed[i : i + BATCH]
        vectors = embed_passages([f"{a.title}\n{a.text}" for a in batch])
        rows = [
            {
                "law_name": a.law_name,
                "law_url": a.law_url,
                "edition_date": a.edition_date.isoformat(),
                "article": a.article,
                "title": a.title,
                "text": a.text,
                "content_hash": a.content_hash,
                "embedding": vector,
            }
            for a, vector in zip(batch, vectors)
        ]
        db.table("law_chunks").upsert(rows, on_conflict="law_name,article").execute()

    current = {(a.law_name, a.article) for a in articles}
    removed = [key for key in existing if key not in current]
    for law_name, article in removed:
        db.table("law_chunks").delete().eq("law_name", law_name).eq("article", article).execute()

    print(f"Articles: {len(articles)}, added or changed: {len(changed)}, removed: {len(removed)}")


if __name__ == "__main__":
    main()
