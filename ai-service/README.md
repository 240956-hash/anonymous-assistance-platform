# ai-service

AI lawyer on FastAPI: retrieval over Kazakhstan laws stored in pgvector and an
answer from the LLM with article references. Deployed on Render.

Owner: Omar Aktoty. Law texts are collected in AAP-57, the law base is AAP-45,
the service is AAP-46.

Environment: copy `.env.example` to `.env`. These keys stay on the server and
in GitHub Secrets only. Question texts must not be written to logs.

## Law base (AAP-45)

- Table `law_chunks` in Supabase: one row per article with its vector
  (pgvector, 384 numbers). Only this service reads and writes it.
- Vectors come from `intfloat/multilingual-e5-small`, computed locally with
  fastembed (8-bit quantized ONNX, 118 MB). No external API; the model is downloaded once from
  Hugging Face.
- Law files and their format: `data/README.md`.

```
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q tests
python -m scripts.ingest_laws
python -m scripts.search_check
```

`ingest_laws` can be run again at any time: unchanged articles are skipped,
changed ones are updated, and articles that disappeared are removed.

## AI lawyer API (AAP-46)

| Method | Path | What it does |
|---|---|---|
| `POST` | `/ask` | Question from the app. Needs `Authorization: Bearer <user token>` and `{"question": "..."}` |
| `GET` | `/health` | Quick check that the process answers (Render health check) |
| `GET` | `/warmup` | Loads the embedding model. Call it a minute before a demo: the free Render plan sleeps after 15 minutes without requests |

Answer of `/ask`:

```json
{
  "answer": "… (ст. 73, КоАП РК)",
  "articles": [{"law_name": "…", "article": "73", "title": "…", "url": "https://adilet.zan.kz/…", "edition_date": "…"}],
  "disclaimer": "Не является юридической консультацией.",
  "sos": false
}
```

How a question is handled:

1. The token is checked with Supabase Auth. No token or an expired one: `401`.
2. Empty question: `422`. Longer than 1000 characters or a body over 16 KB: `413`.
3. More than 10 questions in 10 minutes from one user: `429` with `Retry-After`.
4. A word check looks for a threat to life and sets `sos`. It runs before the
   search, so `sos` comes back even with `413`, `429` and `503`. The app shows
   the SOS screen whenever `sos` is `true`.
5. The question becomes a vector and `match_law_chunks` returns up to 5
   articles with similarity of at least 0.75 (`MIN_SIMILARITY`, to be tuned on
   the control questions of AAP-45 and AAP-62).
6. No suitable article: the answer says so and points to the lawyer in the
   app. Groq is not called.
7. Otherwise Groq (`llama-3.3-70b-versatile`) gets the question and the article
   texts and is told to answer only from them, citing article numbers. If Groq
   is down or slower than 10 s: `503`.

What never leaves the service or reaches the logs:

- Groq receives only the question and the article texts: no user ID, token,
  IP address or chat history.
- The only log line per request is method, path, status and time. Uvicorn's
  access log is off (`--no-access-log`), and a malformed body is not echoed
  back.

Run locally:

```
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Groq and user data

Checked on 2026-12-13 in the GroqCloud docs ("Your Data in GroqCloud",
https://console.groq.com/docs/your-data):

- By default Groq does not retain inference requests; it keeps only usage
  metadata without inputs and outputs.
- Inputs and outputs may be logged temporarily when Groq investigates abuse
  or troubleshoots errors, for up to 30 days unless the law requires longer.
- Any customer can turn on Zero Data Retention in Data Controls
  (https://console.groq.com/settings/data-controls). Then nothing is kept for
  abuse monitoring either. Batch and fine-tuning, which we do not use, stop
  working.
- Retained data is stored in Google Cloud in the United States.

Decision: Zero Data Retention is turned on for the project's Groq account,
and the question is sent without anything that identifies the user.

## Deploy on Render

`render.yaml` in the repository root describes the service (free plan,
512 MB). In Render: New → Blueprint → this repository, then enter
`SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `GROQ_API_KEY`. The model is
downloaded during the build. After the deploy open `/warmup` once.
