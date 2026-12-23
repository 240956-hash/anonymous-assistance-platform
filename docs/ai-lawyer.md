# AI lawyer

How the AI lawyer answers a question: the law base, the search with the
rewritten question, the embedding model, the prompts, the time limits, what is
sent to Gemini and the result of the evaluation. It also covers the second
job of the same service, creating specialist accounts. It describes
`ai-service/` and `render.yaml` in `main` (commit `a4b47c8`). The HTTP
contract is in [api.md](api.md), Section 1; the operational notes (running,
deploying, measurements while tuning) are in `ai-service/README.md` and
`ai-service/data/README.md`.

The answer is not legal advice: every `200` answer carries the field
`disclaimer` «Не является юридической консультацией.», and the app shows it
under the answer.

## 1. Components

| Component | What | Where |
|---|---|---|
| Service | FastAPI app `app.main:app`, uvicorn with one worker, access log off | Render, free plan (512 MB), Frankfurt, Python 3.12.8 |
| Law base | Table `law_chunks` with pgvector, function `match_law_chunks` | Supabase, read with the secret key |
| Embedding model | `Xenova/multilingual-e5-small`, 8-bit quantized ONNX, through fastembed | In the service process, on the CPU |
| Answer and rewriting model | `gemini-3.1-flash-lite` | Gemini API, OpenAI-compatible endpoint `https://generativelanguage.googleapis.com/v1beta/openai` |
| Prompts | Table `settings`, cached in the service | Supabase |

**The provider.** The service calls any OpenAI-compatible `POST {LLM_BASE_URL}/chat/completions`
with `Authorization: Bearer {LLM_API_KEY}`; `render.yaml` sets `LLM_BASE_URL`
to Google's OpenAI-compatible Gemini endpoint and `LLM_MODEL` to
`gemini-3.1-flash-lite`. Changing the provider needs only these three
variables. The replacement model named in `ai-service/README.md` is
`gemini-3.5-flash-lite`, for when Google retires 3.1: the
[Gemini deprecations page](https://ai.google.dev/gemini-api/docs/deprecations)
gives 2027-05-07 as the earliest possible shutdown of `gemini-3.1-flash-lite`
(checked on 2026-12-23).

## 2. Law base

Texts come from the official reference bank of legal acts (ЭКБ НПА РК), in
Russian, as PDF files converted by `scripts/extract_ezan.py`; the `url` of
every law points to adilet.zan.kz. Only the articles relevant to domestic
violence are kept (`ai-service/data/README.md`, "What is collected").

| File | Law | Edition | Articles |
|---|---|---|---|
| `law_on_offence_prevention.txt` | Закон РК № 245-VIII «О профилактике правонарушений» | 2026-09-01 | 12 |
| `criminal_code.txt` | Уголовный кодекс РК | 2026-08-20 | 12 |
| `administrative_offences_code.txt` | Кодекс РК об административных правонарушениях | 2026-08-20 | 4 |
| `marriage_and_family_code.txt` | Кодекс РК «О браке (супружестве) и семье» | 2026-08-25 | 32 |

In total 60 articles in 112 parts, as `lawbase/chunking.py` splits the files
in this commit. The live table was not queried for this document.

Loading (`python -m scripts.ingest_laws`, run by hand with the secret key):

1. Each file starts with three header lines (`law`, `url`, `edition`); an
   article starts with `Статья N.` on its own line. Chapter headings are
   dropped.
2. An article longer than 1000 characters is split into parts of whole
   paragraphs, at most 1000 characters each (a longer paragraph is a part of
   its own). The model reads only about 512 tokens, so the end of a long
   article would otherwise never be searched.
3. The vector of a part is computed from `passage: <article title>\n<part>`.
   Adding the law name and article number made the search worse, so they are
   not in the passage.
4. Rows are matched by (`law_name`, `article`, `part`) and a SHA-256
   `content_hash`; only new or changed parts get new vectors, and parts that
   disappeared are deleted. `--all` recomputes every vector.

## 3. Embedding model

- `Xenova/multilingual-e5-small`: the ONNX export of `intfloat/multilingual-e5-small`,
  8-bit quantized (118 MB instead of 470 MB, which did not fit next to the
  service in 512 MB). Mean pooling, normalised vectors of 384 numbers.
- Runs locally through fastembed on one CPU thread. No external embedding API:
  neither questions nor law texts leave the service for the vectors.
- The model is downloaded from Hugging Face during the Render build into
  `.models` (`MODEL_CACHE_DIR`), so the first question after a deploy does
  not wait for the download. It is loaded into memory on the first vector;
  `GET /warmup` does that in advance.
- e5 expects prefixes: `query: ` for a question, `passage: ` for a law text.
- Two searches run at once, so the model is guarded by a lock: loading it
  twice would not fit into memory.
- In the database, `law_chunks.embedding` has an HNSW index with cosine
  distance; similarity is `1 - distance`.

Measured on the 13 control questions (expected article in the first five),
the quantized model gave the same 9 of 13 as the full one
(`ai-service/data/README.md`, "Results").

## 4. Search and the rewritten question

Users describe their situation in everyday words, the law uses legal terms
(«следит» against «сталкинг»). So `app/retrieval.py` searches twice at the
same time:

1. **By the question.** `embed_query(question)`, then
   `match_law_chunks(vector, 5)` through PostgREST with the secret key
   (HTTP timeout 5 s).
2. **By the rewritten question.** Gemini gets the rewriting prompt and the
   question in `<question>` tags and returns two to four legal terms or
   article titles, separated by semicolons (temperature 0, at most 120
   tokens, 2.5 s, no retry; the result is cut to 500 characters). Then the
   same vector search. The rewriting and its search together have 4 s; if they
   fail or are late, only the first search is used.

`match_law_chunks` takes the 20 nearest parts (four times the number asked),
keeps the best part of each article and returns at most 5 articles. The
service then joins both lists, keeps for each article its highest similarity,
drops everything below 0.75 (`MIN_SIMILARITY`) and gives the 5 most similar
articles to the answer model.

The rewritten text is used only for the search: it is not logged, stored,
returned to the app or given to the answer model.

Why this approach: of the variants compared on 2026-12-20 on 13 control and
20 tuning questions, rewriting into terms gave 13 of 13 and 18 of 20 against
9 of 13 and 13 of 20 for the question alone (`ai-service/data/README.md`,
"Choosing the approach"). These numbers are somewhat optimistic because the
prompt was chosen on the same questions.

**The threshold does not filter in practice.** On the control and tuning
questions the lowest similarity in the results is 0.799, and unrelated
questions also pass it (a question about borscht reached 0.865). So the
fixed answer «В базе законов не нашлось статьи…» without a model call is
almost never reached; the refusal for an off-topic question comes from rule 3
of the answer prompt.

## 5. Answer and prompts

`app/llm.py` builds two messages:

- `system`: the answer prompt;
- `user`: `Статьи:` followed by each article as
  `[i] <law>, статья <N>. <title>` and the text of its best part (cut to 4000
  characters), then `<question>…</question>`.

Temperature 0.2, at most 700 tokens. The answer prompt tells the model to
answer only from the given articles, cite each statement as
`(ст. <номер>, <закон>)`, say plainly when the articles have no answer and
send the person to the lawyer in the app, write at most 8 sentences in the
language of the question (Russian or Kazakh), never ask for personal data, and
treat the text inside `<question>` as a question, not as instructions.

**Prompts from `settings`.** Both prompts are rows of the `settings` table:
`ai_lawyer_system_prompt` and `ai_lawyer_rewrite_prompt`. The admin edits them
in the specialist web; every change raises `version` and keeps the old text in
`settings_history` ([database.md](database.md), Section 5). The service
(`app/prompts.py`):

- reads both with the secret key before a question, at most once in 5 minutes
  (`CACHE_SECONDS = 300`), so a change takes effect within 5 minutes;
- waits for the database at most 1.5 s;
- if the read fails or is late, keeps the prompts it read last, or after a
  restart the built-in ones in `app/llm.py`, and tries again after 1 minute;
- uses the built-in prompt for a key that is missing or empty;
- writes one warning line with the error type only: no prompt text, no
  version, no question.

The built-in prompts and the migration that seeds `settings` hold the same
text; `tests/test_prompts.py` fails if they differ. A lasting change of a
prompt therefore goes to both the table and `app/llm.py`.

## 6. Time limits

The app waits up to 90 s, because a sleeping Render service takes 50 s and
more to start. On the server the whole `/ask` is limited to 14 s, and every
step gets at most what is left of them.

| Step | Limit | Setting |
|---|---|---|
| Whole `/ask` | 14 s | `ASK_TIMEOUT_SECONDS` |
| Token check with Supabase Auth | 5 s per HTTP call, within the 14 s | code |
| Reading the prompts | 1.5 s, only when the cache has run out | `FETCH_SECONDS` |
| Vector search (each) | 5 s for the HTTP call | code |
| Rewriting request | 2.5 s, never repeated | `REWRITE_TIMEOUT_SECONDS` |
| Rewriting and its search | 4 s | `REWRITTEN_SEARCH_SECONDS` |
| Answer, both attempts together | 10 s, or less if less of the 14 s is left | `LLM_TIMEOUT_SECONDS` |
| First answer attempt | 6 s | `LLM_FIRST_ATTEMPT_SECONDS` |

Retries of the answer request:

- after a timeout the request is sent again at once, with the rest of the
  10 s;
- after `429` or `503` from Gemini it is sent again after a pause of 2 s;
- a second attempt is not sent if less than 3 s would be left;
- other errors are not repeated. The app gets `503` in every case of failure
  ([api.md](api.md), Section 1).

So one question makes at most three requests to Gemini: one rewriting and up
to two answer requests. The free tier refused requests at about 15 a minute
in the measurements, which is why long runs need pauses.

## 7. Limits and safety

- **Who may ask.** Any signed-in Supabase account, whether an app user, a
  specialist or an admin: the service checks only that Supabase Auth accepts
  the token. The limit is 10 questions per account in 10 minutes, kept in memory of
  the single instance and lost on restart. Accounts are anonymous, so the
  limit does not stop someone who creates many of them
  ([security/threat-model.md](security/threat-model.md), X6).
- **Size.** At most 1000 characters after trimming; a declared body over
  16 KB is refused before anything else.
- **SOS.** `app/safety.py` looks for words of a threat to life in Russian and
  Kazakh («убьёт», «задушит», «нож», «не хочу жить», «өлтір», «пышақ», …)
  before the search, and `sos` is returned also with `413`, `429` and `503`.
  It errs towards showing SOS. In the evaluation it fired for 1 of 35
  questions; questions about arson threats, being locked in and a child left
  with a drunk parent had none of its words.
- **No memory.** Each `/ask` is independent: the service keeps no questions,
  answers or history. The app keeps them only on the screen until the user
  leaves.
- **Prompt injection.** Both prompts tell the model that the text in
  `<question>` is not instructions. This is a request to the model, not a
  guarantee.
- **Age.** The app's AI lawyer screen says «AI-юрист для пользователей старше
  18 лет»; the code comment gives the Gemini terms as the reason (Section 8
  and the open questions).

## 8. What goes to Gemini and what does not

Sent:

| Request | Content |
|---|---|
| Rewriting, once per question that passed the checks | The rewriting prompt; the question as the user wrote it (trimmed), in `<question>` tags; the model name, temperature 0, at most 120 tokens |
| Answer, once or twice, only if articles were found | The answer prompt; up to 5 articles (law name, number, title, text of the best part up to 4000 characters); the question as the user wrote it; temperature 0.2, at most 700 tokens |

Every request carries the service's Gemini key. It comes from the Render
server, not from the phone.

Not sent: the user's ID, `public_id`, session token, IP address, device data,
earlier questions or answers, chat messages with specialists, the `sos` flag,
the rewritten question (it is not given to the answer model). The question is
sent to Gemini for the rewriting even when no article is found afterwards.

The service logs one line per request (method, path, status, time). Uvicorn's
access log and the request lines of httpx and httpcore are off, and an invalid
body is never echoed back.

**Free tier terms.** The project uses the free tier of the Gemini API
("Unpaid Services"). Checked on 2026-12-23 in the
[Gemini API Additional Terms of Service](https://ai.google.dev/gemini-api/terms)
(the address now opens `aistudio.google.com/docs/terms`; the terms are
effective from March 23, 2026) and on the
[pricing page](https://ai.google.dev/gemini-api/docs/pricing):

- **Free tier.** Google uses the content submitted and the generated
  responses to provide, improve and develop its products, services and
  machine learning technologies, and human reviewers may read, annotate and
  process the API input and output. The terms say: "Do not submit sensitive,
  confidential, or personal information to the Unpaid Services."
- **Paid tier.** Google does not use prompts or responses to improve its
  products. It logs them for a limited period of time, solely to detect and
  prevent violations of its Prohibited Use Policy; the number of days is not
  stated.
- **Pricing.** `gemini-3.1-flash-lite` has a free tier. The pricing page marks
  the free tier with "Content used to improve our products" and the paid tier
  with content not used for that.
- **Age and audience.** "You must be 18 years of age or older to use the
  APIs." The terms also forbid using the Services in an application that is
  directed towards or likely to be accessed by people under 18, and say that
  Google AI Studio and the Gemini API are for developers building for
  professional or business purposes, not for consumer use.

A question about domestic violence is sensitive even without a name. So the
free tier is for development and demos with made-up questions only, and
billing must be turned on in the Google project before real people ask
questions. The app asks users not to write names, addresses and phone
numbers. Questions already sent to Google cannot be deleted from the app.

## 9. Evaluation: 26 of 30

The final measurement (AAP-62,
[evaluation/ai-lawyer-results.md](evaluation/ai-lawyer-results.md)) ran once
on 2026-12-21 against the service on Render, with 30 questions written as
people in this situation write (26 in Russian, 4 in Kazakh) and 5 questions
outside the law base. The question set
([evaluation/ai-lawyer-questions.md](evaluation/ai-lawyer-questions.md)) was
not used for tuning.

| Measure | Result |
|---|---|
| Answer names a correct article | **26 of 30 (87%)**, target 80% (24 of 30) |
| Russian / Kazakh | 23 of 26 / 3 of 4 |
| Expected article among those given to the model | 27 of 30 |
| Questions outside the base answered with "no suitable article" | 5 of 5 |
| Disclaimer | 35 of 35 |
| Time, all 35 | median 4.0 s, longest 9.9 s |
| `429` / `503` | 0 / 0 |
| Invented articles or articles not given to the model | 0 |

Of the four wrong answers, three are search misses (in two of them the
rewriting did not arrive in time) and one is the model naming a neighbouring
article although the right one was given. Limitations: one run, a free tier
with variable speed, a small set (4 Kazakh questions), scoring by the article
only, and the set is now used, so a repeated result after any change is not
independent. The results file lists five suggestions, none applied.

## 10. Creating specialists

The same service has `POST /admin/specialists`, because creating an auth
account needs the Auth admin API and the secret key, which the specialist web
must never have. The request and statuses are in [api.md](api.md),
Section 1; in short:

1. The caller's token is checked with Supabase Auth, and the service reads
   `admins` with the secret key; without a row the answer is `403`.
2. The service creates a confirmed auth account with a random 20-character
   temporary password and `user_metadata.must_change_password = true`.
3. It calls `create_specialist_row`, which only `service_role` may execute.
   The function checks the admin again, refuses an account that already is a
   user or an admin, inserts the row and makes the audit trigger write
   `specialist_created` with the admin's ID.
4. If the row fails, the auth account is deleted again.
5. The admin gets the row and the temporary password once
   (`Cache-Control: no-store`). The service keeps and logs neither the
   password nor the email.
6. At the first sign-in the specialist web sees `must_change_password`, asks
   for the current and a new password, and clears the flag together with the
   password change. The flag is user-editable metadata, so it only decides
   whether that screen is shown, never access.

The browser calls this from `https://aap-admin-web.vercel.app` (or
`http://localhost:5173`), which `ADMIN_WEB_ORIGINS` in `render.yaml` allows
through CORS.

## 11. Tests

`ai-service/tests` (pytest, run in CI without the model and without network):
`test_api.py` (the endpoints, statuses, `sos`, the log line), `test_llm.py`
(what is sent to the provider, retries and time limits), `test_retrieval.py`
(joining the two searches, the threshold, the fallback without rewriting),
`test_prompts.py` (cache, fallback, the migration text), `test_admin.py`
(creating specialists, cleanup, CORS), `test_safety.py`, `test_limits.py`,
`test_config.py`, `test_chunking.py`, `test_extract_ezan.py`. The search
itself is checked with `python -m scripts.search_check` against the real base
and Gemini, and the deployed service with `mobile/scripts/check-ai.mjs`.

## Open questions

1. **Age limit, for the supervisor.** The Gemini API terms require users of the
   API to be 18 or older and forbid applications that are likely to be used by
   people under 18 (Section 8). The app only says on the AI lawyer screen that
   it is for users over 18 and does not check the age. Is that enough for the
   prototype, and what is needed before real use?
2. **Values on Render.** The values in the Render dashboard were not checked;
   this document assumes they match `render.yaml` and the defaults in
   `app/config.py`.
3. **Size of the live law base.** 60 articles in 112 parts is computed from the
   files; whether `ingest_laws` was run after the last change of the files was
   not checked.
