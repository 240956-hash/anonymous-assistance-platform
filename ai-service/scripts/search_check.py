"""Check the law search on control or tuning questions (AAP-45, AAP-79).

Run from ai-service/:  python -m scripts.search_check [--set tuning] [--original]
For each question in data/control_questions.json (or, with --set tuning, in
data/tuning_questions.json) one of the expected articles must be among the
first 5 results. Each case is
{"question": ..., "expected": [{"law_name": ..., "article": ...}, ...]}.
The search is the one of /ask (app.retrieval): by the question and by its
rewriting into legal terms. --original searches by the question alone, as
/ask does when the rewriting fails.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv

from app import llm
from app.config import load_settings
from app.retrieval import embed, find_articles

DATA = Path(__file__).resolve().parent.parent / "data"
SETS = {"control": DATA / "control_questions.json", "tuning": DATA / "tuning_questions.json"}
# The free tier of the provider refuses about 15 requests a minute and more.
PAUSE_SECONDS = 4.5


async def check(questions: Path, original: bool) -> bool:
    settings = load_settings()
    cases = json.loads(questions.read_text(encoding="utf-8"))
    embed("прогрев")  # so that loading the model does not count as search time
    rewritten = 0

    async def rewrite(http, settings, question):
        nonlocal rewritten
        text = None if original else await llm.rewrite_question(http, settings, question)
        rewritten += text is not None
        return text

    passed = 0
    times, similarities = [], []
    async with httpx.AsyncClient() as http:
        for number, case in enumerate(cases):
            if number and not original:
                await asyncio.sleep(PAUSE_SECONDS)
            started = time.monotonic()
            articles = await find_articles(http, settings, case["question"], rewrite)
            times.append(time.monotonic() - started)
            similarities += [a.similarity for a in articles]
            found = [(a.law_name, a.article) for a in articles]
            expected = [(e["law_name"], e["article"]) for e in case["expected"]]
            places = [found.index(e) + 1 for e in expected if e in found]
            passed += bool(places)
            wanted = ", ".join(a for _, a in expected)
            print(f"{'PASS' if places else 'FAIL'}  {case['question']}  -> expected article {wanted}"
                  + (f", place {min(places)}" if places else f", got {[a for _, a in found]}"))

    print(f"\n{passed} of {len(cases)} passed.")
    if not original:
        # A question that was not rewritten is checked by the search without rewriting.
        print(f"Rewritten in time: {rewritten} of {len(cases)}.")
    print(f"Search time: median {sorted(times)[len(times) // 2]:.1f} s, longest {max(times):.1f} s.")
    print(f"Lowest similarity of a result: {min(similarities, default=0):.3f}"
          f" (MIN_SIMILARITY {settings.min_similarity}).")
    return passed == len(cases)


def main() -> None:
    parser = argparse.ArgumentParser(description="Check the law search on control or tuning questions.")
    parser.add_argument("--set", choices=SETS, default="control", help="which questions to ask")
    parser.add_argument("--original", action="store_true", help="search without rewriting the question")
    args = parser.parse_args()
    load_dotenv()
    raise SystemExit(0 if asyncio.run(check(SETS[args.set], args.original)) else 1)


if __name__ == "__main__":
    main()
