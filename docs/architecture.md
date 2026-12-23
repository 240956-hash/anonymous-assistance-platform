# Architecture

How the platform is built: its parts, where they run, what each of them holds
and how data moves between them. It describes `main` as of AAP-76 (commit
`a4b47c8`). Details are in:

- [database.md](database.md): tables, access rules, deletion, Realtime;
- [api.md](api.md): the HTTP API of the AI lawyer and the database functions
  that clients call;
- [ai-lawyer.md](ai-lawyer.md): law search, the model, prompts, limits and what
  goes to Gemini;
- [security/roles.md](security/roles.md) and
  [security/threat-model.md](security/threat-model.md): roles, the access
  matrix and the threats.

The first prototype was built on Django; it is kept in the tag
`django-prototype` and is not described here.

## 1. Parts

| Part | Folder | Technology | Where it runs | Who uses it |
|---|---|---|---|---|
| Mobile app | `mobile/` | React Native with Expo, Android APK built with EAS | The user's phone | People who need help, signed in anonymously |
| Specialist web | `admin-web/` | React, Vite | Vercel (`aap-admin-web.vercel.app`) | Lawyers, psychologists and the admin, signed in with email and password |
| Database and backend | `supabase/` | Supabase: PostgreSQL, Auth, PostgREST, Realtime, pgvector, pg_cron | Supabase cloud project, region eu-west-1 | Both clients, through the publishable key and the user's session; the AI lawyer service, through the secret key |
| AI lawyer service | `ai-service/` | Python 3.12, FastAPI, uvicorn, httpx, fastembed | Render, free plan, Frankfurt, one instance (`render.yaml`) | The mobile app (`/ask`), the specialist web (`/admin/specialists`) |
| Answer model | none | Gemini `gemini-3.1-flash-lite` through Google's OpenAI-compatible API | Google | Only the AI lawyer service |
| Embedding model | none | `Xenova/multilingual-e5-small`, 8-bit ONNX | Inside the AI lawyer service, on its CPU | Only the AI lawyer service. Downloaded from Hugging Face during the Render build |

There is no backend of its own besides the AI lawyer service. Everything else
runs in the database: access rules are RLS policies and column privileges,
and server logic is Postgres functions and triggers (registration, recovery,
assignment of requests, status changes, deletion, audit, retention).

```mermaid
flowchart LR
  App["Mobile app<br/>(publishable key)"]
  Web["Specialist web<br/>(publishable key)"]
  subgraph Supabase
    Auth["Auth"]
    API["PostgREST<br/>tables and functions under RLS"]
    RT["Realtime<br/>requests, messages"]
    DB[("PostgreSQL<br/>pgvector, pg_cron")]
  end
  AI["AI lawyer service<br/>(Render, secret key)"]
  Gemini["Gemini API"]
  HF["Hugging Face<br/>(model download at build)"]

  App -- "sign-in, data" --> Auth & API
  App -- "chat events" --> RT
  Web -- "sign-in, data" --> Auth & API
  Web -- "chat events" --> RT
  App -- "POST /ask" --> AI
  Web -- "POST /admin/specialists" --> AI
  AI -- "token check, law search,<br/>prompts, new specialists" --> Auth & API
  AI -- "question, articles" --> Gemini
  HF -. "build" .-> AI
  API --- DB
  RT --- DB
```

## 2. Keys and accounts

| Key or account | Where it is | What it allows |
|---|---|---|
| Supabase publishable key | `mobile/.env`, `admin-web/.env`, built into the APK and the web bundle | Only what RLS and the grants allow the `anon` and `authenticated` roles |
| User session (JWT) | The client that signed in | Acts as `authenticated` with `auth.uid()` of the account |
| Supabase secret key | Render environment of the AI lawyer service; locally `ai-service/.env` | `service_role`: bypasses RLS. Never in a client |
| Gemini key (`LLM_API_KEY`) | Render environment; locally `ai-service/.env` | Requests to the Gemini API |

`render.yaml` holds only the names of the secret variables (`sync: false`);
their values are entered in the Render dashboard. The GitHub Actions
workflows use neither secret key. Accounts:

- **User**: an anonymous Supabase Auth account plus a row in `users` with a
  random ID (`public_id`) and a bcrypt hash of a six-word phrase. No phone,
  email or name.
- **Specialist**: an email and password account plus a row in `specialists`
  (`lawyer` or `psychologist`). Created only by the admin through
  `POST /admin/specialists`. The test accounts are `aap.lawyer@example.com`
  and `aap.psychologist@example.com`.
- **Admin**: an email and password account plus a row in `admins`, added by
  the project owner with SQL.

## 3. Main flows

### Registration and recovery

1. The app signs in anonymously with Supabase Auth on the first run.
2. It makes a six-word phrase on the phone and calls `register_user(phrase)`.
   The database stores the bcrypt hash and returns only the new `public_id`.
3. On a new phone the app signs in anonymously again and calls
   `recover_access(public_id, phrase)`. On success the account, its requests
   and its messages move to the new auth account, and the old one is deleted.
   Five failures for one ID within 15 minutes lock it for that time.

### Request and chat with a specialist

1. The app inserts a row into `requests` (category `legal` or `psych`, text).
   A trigger sets the status `new` and assigns the active specialist of the
   matching role with the fewest open requests.
2. The specialist web reads the assigned requests and their `messages`; the
   app reads its own. Both insert messages directly, and RLS checks the author
   and the request.
3. Both clients subscribe to Realtime: INSERT on `messages` and UPDATE on
   `requests` of the open request. Realtime sends a row only to subscribers
   whose SELECT policy allows it.
4. Triggers move the status: a specialist reply sets `answered`, a new user
   message sets `in_progress` again; the user or the specialist can close.

### AI lawyer

1. The app sends `POST /ask` to the service with the user's session token.
2. The service checks the token with Supabase Auth, the length and the
   per-user limit, and looks for words of a threat to life (`sos`).
3. It searches the law base twice at once: by the question and by its
   rewriting into legal terms by Gemini. Vectors are computed in the service;
   `match_law_chunks` in Supabase finds the nearest articles.
4. Gemini gets the question and up to five articles and answers only from
   them. The service returns the answer, the articles, the disclaimer and
   `sos`. Nothing about the question is stored.

### Creating a specialist

1. The admin fills in the form in the admin section of the specialist web,
   which calls `POST /admin/specialists` with the admin's session token.
2. The service checks the token and the `admins` row, creates a confirmed
   auth account with a random temporary password and
   `must_change_password: true`, then calls `create_specialist_row`, which
   checks the admin again and writes the audit entry.
3. The admin sees the temporary password once; the specialist web asks the
   specialist for a new one at the first sign-in.

Specialists are never deleted from the web: the admin switches them off, and
their open requests go to another active specialist of the same role
([database.md](database.md), Section 5).

### Deletion

- The user deletes a request (`delete_request`) or the whole account
  (`delete_my_account`); foreign keys remove the messages and requests with
  them.
- Every night at 03:20 UTC (08:20 in Astana) pg_cron runs
  `private.run_retention()`: closed requests 30 days
  after closing, recovery attempts older than a day, anonymous sign-ins that
  never registered after 7 days.

## 4. Hosting limits

- **Render free plan**: 512 MB of memory, one instance with one uvicorn
  worker. The service sleeps after 15 minutes without requests; the first
  request then waits for it to start (the app allows 90 s and calls
  `/warmup` while the user types). The rate limit is kept in memory and is
  lost on restart.
- **Gemini free tier**: few requests a minute, response time varies, and
  Google may use the requests to improve its products. It is for development
  and demos with made-up questions only ([ai-lawyer.md](ai-lawyer.md),
  Section 8).
- **Supabase**: Realtime sends only INSERT and UPDATE; pg_cron runs the
  nightly retention.

## 5. Checks

| Where | What |
|---|---|
| `.github/workflows/ci.yml`, on every pull request to `main` and push to `main` | `mobile`: ESLint, `tsc`, Jest. `admin-web`: lint, Vitest, type check and build. `ai-service`: pytest with `requirements-test.txt`. `migrations`: every migration applied to an empty local database, then the pgTAP tests in `supabase/tests/database`. No secrets |
| `.github/workflows/integration.yml`, by hand | `mobile/scripts/check-*.mjs` against the live Supabase project and the AI lawyer on Render |
| `docs/evaluation/` | The one-time measurement of the AI lawyer on 30 questions (AAP-62) |
