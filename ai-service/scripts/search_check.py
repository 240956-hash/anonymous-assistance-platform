"""Check the law search on control questions (AAP-45).

Run from ai-service/:  python -m scripts.search_check
For each question in data/control_questions.json one of the expected articles
must be among the first 5 results. Each case is
{"question": ..., "expected": [{"law_name": ..., "article": ...}, ...]}.
"""

from __future__ import annotations

import json
from pathlib import Path

from dotenv import load_dotenv

from lawbase.embeddings import embed_query
from lawbase.store import client

QUESTIONS = Path(__file__).resolve().parent.parent / "data" / "control_questions.json"


def main() -> None:
    load_dotenv()
    db = client()
    cases = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    passed = 0
    for case in cases:
        rows = db.rpc("match_law_chunks", {"query_embedding": embed_query(case["question"]), "match_count": 5}).execute().data
        found = [(r["law_name"], r["article"]) for r in rows]
        expected = [(e["law_name"], e["article"]) for e in case["expected"]]
        places = [found.index(e) + 1 for e in expected if e in found]
        ok = bool(places)
        passed += ok
        wanted = ", ".join(a for _, a in expected)
        print(f"{'PASS' if ok else 'FAIL'}  {case['question']}  -> expected article {wanted}"
              + (f", place {min(places)}" if ok else f", got {[a for _, a in found]}"))
    print(f"\n{passed} of {len(cases)} passed.")
    raise SystemExit(0 if passed == len(cases) else 1)


if __name__ == "__main__":
    main()
