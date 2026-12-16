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
   articles with similarity of at least 0.75 (`MIN_SIMILARITY`, tuned only on
   the 13 control questions, AAP-45 and AAP-46).
6. No suitable article: the answer says so and points to the lawyer in the
   app. The LLM is not called.
7. Otherwise the LLM gets the question and the article texts and is told to
   answer only from them, citing article numbers. If it gives no usable
   answer, `/ask` returns `503`; see "Time limits and the repeated request".

Time limits and the repeated request:

- All work with the LLM provider for one question fits into 13 s
  (`LLM_TIMEOUT_SECONDS`), counted from the start of the first request. There
  are never more than two requests.
- The first request may take up to 7 s (`LLM_FIRST_ATTEMPT_SECONDS`). Usually
  the answer comes in 1–4 s, but some requests hang, so after a timeout the
  question is sent once more at once, with the rest of the 13 s.
- If the provider is over its limit (`429`) or overloaded (`503`), the request
  is repeated once after a pause of 2 s, also with the rest of the 13 s.
- If less than 3 s would be left for the second request, it is not sent and
  the error comes at once.
- After `429` or `503` from the provider the app gets `503` with a request to
  try again in a minute. After timeouts and other errors it gets `503` saying
  that the AI lawyer is unavailable. Other errors are not repeated.

What never leaves the service or reaches the logs:

- The LLM provider receives only the question and the article texts: no user ID, token,
  IP address or chat history.
- The only log line per request is method, path, status and time. Uvicorn's
  access log is off (`--no-access-log`), and a malformed body is not echoed
  back.

Run locally:

```
cp .env.example .env    # then fill in the keys
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The LLM provider is set by three required variables. Any provider with an
OpenAI-compatible `/chat/completions` works without code changes:

| Variable | Now | What it is |
|---|---|---|
| `LLM_API_KEY` | secret | Key of the provider |
| `LLM_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` | API address without `/chat/completions` |
| `LLM_MODEL` | `gemini-3.1-flash-lite` | Model name |

To try another model without editing `.env`, set the variable in the command:

```
LLM_MODEL=gemini-3.5-flash-lite uvicorn app.main:app
```

The key is created in Google AI Studio. Keys of the new format (`AQ.`) work
with this address.

Models tried on 2026-12-16 on the free tier with the control questions and
short requests:

| Model | Requests answered within 10 s |
|---|---|
| `gemini-3.1-flash-lite` | 13 of 14 questions, 8 of 8 short requests |
| `gemini-3.5-flash-lite` | 13 of 22 questions, 7 of 8 short requests |
| `gemini-flash-latest` | 3 of 8 short requests |

The rest were `503` ("high demand") from Google or timeouts.

`gemini-3.1-flash-lite` is free and may be shut down by Google no earlier than
2027-05-07 (https://ai.google.dev/gemini-api/docs/deprecations). The
replacement is `gemini-3.5-flash-lite`, set through `LLM_MODEL`.

## Gemini and user data

Checked on 2026-12-16 in the Gemini API terms
(https://ai.google.dev/gemini-api/terms) and pricing
(https://ai.google.dev/gemini-api/docs/pricing):

- The project uses the free tier. There Google may use questions and answers
  to improve its products, and human reviewers may read them. The terms say
  not to submit sensitive, confidential or personal information.
- On the paid tier prompts and answers are not used to improve products.
  Google logs them for a limited time to detect violations; the number of days
  was not found in these pages.

Questions about domestic violence are sensitive even without a name, so the
free tier is only for development and demos with made-up questions. Before
real users ask questions, turn on billing for the Google project. When the
provider changes, check its rules again and update this section.

## Deploy on Render

`render.yaml` in the repository root describes the service (free plan,
512 MB). In Render: New → Blueprint → this repository, then enter
`SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `LLM_API_KEY`. `LLM_BASE_URL` and
`LLM_MODEL` are set in the file. The embedding model is downloaded during the
build. After the deploy open `/warmup` once.
