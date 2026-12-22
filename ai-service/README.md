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
python -m scripts.search_check                # 13 control questions
python -m scripts.search_check --set tuning   # 20 tuning questions
```

`ingest_laws` can be run again at any time: unchanged articles are skipped,
changed ones are updated, and articles that disappeared are removed.

## AI lawyer API (AAP-46)

| Method | Path | What it does |
|---|---|---|
| `POST` | `/ask` | Question from the app. Needs `Authorization: Bearer <user token>` and `{"question": "..."}` |
| `POST` | `/admin/specialists` | New specialist account, for an admin only (AAP-48, see below) |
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
5. The law is searched twice at once: by the question and by the question
   rewritten into legal terms by the LLM (AAP-79). Each text becomes a vector,
   `match_law_chunks` finds the nearest articles, and the 5 most similar ones
   of both searches with similarity of at least 0.75 (`MIN_SIMILARITY`) are
   used. If the rewriting fails or is late, the search by the question is
   enough. The measurements are in `data/README.md`.
6. No suitable article: the answer says so and points to the lawyer in the
   app. The LLM is not asked for an answer. In the measurements this no
   longer happened: the threshold of 0.75 cut off nothing, and unrelated
   questions passed it with a high similarity. The refusal to answer them is
   now provided by the model (rule 3 of the answer prompt), see
   `data/README.md`.
7. Otherwise the LLM gets the question as the user wrote it and the article
   texts and is told to answer only from them, citing article numbers. Both
   prompts come from the database, see "Prompts in the database". If it
   gives no usable answer, `/ask` returns `503`; see "Time limits and the
   repeated request".

Time limits and the repeated request:

- The whole `/ask` takes at most 14 s (`ASK_TIMEOUT_SECONDS`), so that with the
  network between the app and the service the answer comes within 15 s. Every
  step gets no more than what is left of them.
- The rewriting may take up to 2.5 s (`REWRITE_TIMEOUT_SECONDS`) and is never
  repeated. Together with the search by it, it has 4 s.
- That leaves 10 s for the answer (`LLM_TIMEOUT_SECONDS`, 13 s before the
  rewriting was added), counted from the start of the first request for it.
  There are never more than two such requests.
- The first one may take up to 6 s (`LLM_FIRST_ATTEMPT_SECONDS`). Usually
  the answer comes in 1–4 s, but some requests hang, so after a timeout the
  question is sent once more at once, with the rest of the 10 s.
- If the provider is over its limit (`429`) or overloaded (`503`), the request
  is repeated once after a pause of 2 s, also with the rest of the 10 s.
- One question now takes two requests to the provider, so its limit of
  requests per minute is reached with half as many questions. Over the limit,
  the search uses the question alone, and the answer is requested as above.
  Long runs such as the 30 questions of AAP-62 need pauses between the
  questions, see `data/README.md`.
- If less than 3 s would be left for the second request, it is not sent and
  the error comes at once.
- After `429` or `503` from the provider the app gets `503` with a request to
  try again in a minute. After timeouts and other errors it gets `503` saying
  that the AI lawyer is unavailable. Other errors are not repeated.

What never leaves the service or reaches the logs:

- The LLM provider receives only the question (for the rewriting) and the
  question with the article texts (for the answer): no user ID, token, IP
  address or chat history.
- The rewritten question is used only for the search. It is not logged, stored
  or returned to the app.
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

## Prompts in the database (AAP-48)

The answer prompt and the rewriting prompt are kept in the Supabase table
`settings` (keys `ai_lawyer_system_prompt` and `ai_lawyer_rewrite_prompt`).
The admin changes them; the app and the specialists cannot read them. The
service reads both with the secret key before a question, at most once in
5 minutes (`app/prompts.py`), so a change takes effect within 5 minutes. Each
change raises `version` in the table, keeps the replaced text in
`settings_history` and writes `setting_changed` with the admin, the key and the
new version to `audit_events` (`supabase/README.md`).

If the database does not answer within 1.5 s or answers with an error, the
service uses the prompts it read last or, after a restart, the built-in ones
in `app/llm.py`, and tries again after a minute. The built-in prompts are the
initial values of the table; `tests/test_prompts.py` checks that the migration
holds the same text. To change a prompt for good, change both the table and
`app/llm.py`. The log gets one line when the prompts cannot be read, with the
error type only: no prompt text, no version and no question.

## Creating specialists (AAP-48)

`POST /admin/specialists` with `Authorization: Bearer <admin token>` and

```json
{"email": "lawyer@example.com", "display_name": "Имя для чата", "role": "lawyer"}
```

`role` is `lawyer` or `psychologist`. The service checks the token with
Supabase Auth and that the caller has a row in `admins`, then creates a
confirmed auth account with a random temporary password and
`must_change_password: true` in its user metadata, and the `specialists`
row through `create_specialist_row`. The database writes `specialist_created`
to `audit_events` with the admin's ID. If the row fails, the auth account is
deleted again.

| Status | When |
|---|---|
| `201` | Created. Body: `specialist` (`id`, `email`, `role`, `display_name`, `is_active`, `created_at`) and `temporary_password`, with `Cache-Control: no-store` |
| `401` | No token or an expired one |
| `403` | The caller is not an admin. Nothing is created |
| `409` | An account with this email already exists |
| `422` | Invalid email, a name that is empty or longer than 100 characters, or another role |
| `503` | Supabase did not answer or failed. The log line names the status, never the email or the password |

The temporary password is shown to the admin once; the service does not keep
or log it. The admin gives it to the specialist in person and does not keep a
copy. The specialist web sees `must_change_password` and makes the specialist
change the password at the first sign-in, which clears the flag (AAP-76).

The specialist web calls this from the browser, so its address must be in
`ADMIN_WEB_ORIGINS` (comma-separated). On Render it is set in `render.yaml`:
`https://aap-admin-web.vercel.app,http://localhost:5173`, the deployed
specialist web and the local one. Without it no browser page can call the
service; the app is not a browser and does not need it.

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
`SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `LLM_API_KEY`. `LLM_BASE_URL`,
`LLM_MODEL` and `ADMIN_WEB_ORIGINS` are set in the file. The embedding model
is downloaded during the build. After the deploy open `/warmup` once.

After merging AAP-48:

1. Apply the migrations (`supabase/README.md`, "After merging AAP-48").
2. `ADMIN_WEB_ORIGINS` comes from `render.yaml` with the Blueprint sync. If
   Render → the service → Environment does not show it after the deploy, sync
   the Blueprint or add it there with the value from `render.yaml`.
3. If the merge did not start a deploy (auto-deploy off), use Manual Deploy →
   Deploy latest commit.
4. Check `GET /health`, then the AI lawyer with
   `node scripts/check-ai.mjs` in `mobile/` (or the Integration checks
   workflow, check `ai`). The Render log must have no line
   "Prompts not read from the database".
