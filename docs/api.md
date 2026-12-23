# API

The platform has two interfaces for its clients:

1. **The AI lawyer service** (`ai-service/`, FastAPI on Render): four HTTP
   endpoints, Section 1.
2. **Supabase** (PostgREST, Auth, Realtime): the clients read and write tables
   directly under RLS and call a few Postgres functions, Section 2. Who may do
   what on which table is in [database.md](database.md) and
   [security/roles.md](security/roles.md).

Everything here comes from `ai-service/app/main.py`, `ai-service/app/admin.py`
and `supabase/migrations` in `main` (commit `a4b47c8`). How the AI lawyer
finds articles and answers: [ai-lawyer.md](ai-lawyer.md).

## 1. AI lawyer service

Base address: the Render address of the service, in `EXPO_PUBLIC_AI_SERVICE_URL`
(mobile) and `VITE_AI_SERVICE_URL` (specialist web). The service has no
OpenAPI page: `/docs`, `/redoc` and `/openapi.json` are switched off.

| Method | Path | Token | Called by |
|---|---|---|---|
| `POST` | `/ask` | Any Supabase session | Mobile app |
| `POST` | `/admin/specialists` | Session of an account with a row in `admins` | Admin section of the specialist web |
| `GET` | `/health` | none | Render health check |
| `GET` | `/warmup` | none | Mobile app while the user types; by hand before a demo |

Common rules:

- The token is `Authorization: Bearer <access token>` of a Supabase session.
  The service checks it by calling Supabase Auth (`GET /auth/v1/user`), so a
  deleted account or an ended session is rejected.
- A body whose `Content-Length` is over 16,384 bytes gets `413`
  (`{"detail": "Вопрос слишком длинный."}`) before anything else is checked.
- A body that is not the expected JSON gets `422` with a fixed text; the input
  is never echoed back. This check runs before the token check.
- Errors are `{"detail": "<Russian text>"}`; on `/ask` they may also have
  `sos`.
- Each request writes one log line: method, path, status and time in ms. No
  bodies, tokens or emails.
- CORS: only when `ADMIN_WEB_ORIGINS` is set (in `render.yaml`:
  `https://aap-admin-web.vercel.app,http://localhost:5173`). Then those
  origins may send `POST` with `Authorization` and `Content-Type`; the
  preflight answer is cached for 600 s. The mobile app is not a browser and
  does not need CORS.

### POST /ask

Request:

```json
{"question": "Что делать, если муж угрожает?"}
```

Answer `200`:

```json
{
  "answer": "… (ст. 60, Закон РК «О профилактике правонарушений»)",
  "articles": [
    {"law_name": "…", "article": "60", "title": "…",
     "url": "https://adilet.zan.kz/rus/docs/…", "edition_date": "2026-09-01"}
  ],
  "disclaimer": "Не является юридической консультацией.",
  "sos": false
}
```

- `articles`: the articles found by the search and given to the model, most
  similar first, at most 5. The answer may name fewer of them.
- `sos`: `true` when the question has words of a threat to life
  (`app/safety.py`). The app then shows the SOS screen.
- When no article passes the similarity threshold, `answer` is a fixed text
  («В базе законов не нашлось статьи…») and `articles` is empty; the model is
  not asked for an answer.

Checks in the order they run:

| Status | When | `sos` in the body |
|---|---|---|
| `413` | Declared body over 16 KB | no |
| `422` | No JSON or no string `question` | no |
| `401` | No token, a malformed header, or Supabase Auth rejects the token | no |
| `503` | Supabase Auth did not answer in time or failed | no |
| `422` | The question is empty after trimming | no |
| `413` | The trimmed question is longer than 1000 characters (`MAX_QUESTION_CHARS`) | yes |
| `429` | More than 10 questions from this account in 10 minutes (`RATE_LIMIT`, `RATE_WINDOW_SECONDS`); header `Retry-After` in seconds | yes |
| `503` | The law search failed or did not finish in time («База законов сейчас недоступна.») | yes |
| `503` | Gemini answered `429` or `503` twice, or once with no time left for a second try («…перегружен, попробуйте через минуту.») | yes |
| `503` | Gemini timed out or gave no usable answer («AI-юрист сейчас недоступен.») | yes |
| `200` | Answer | yes |

The whole request is limited to 14 s (`ASK_TIMEOUT_SECONDS`); the steps and
their time limits are in [ai-lawyer.md](ai-lawyer.md), Section 6. A request
that passes the length checks counts towards the limit of 10, whatever
happens after it. The limit is per Supabase account and is kept in the memory
of the single instance.

### POST /admin/specialists

Creates a specialist account. Request, with the admin's token:

```json
{"email": "aap.new-lawyer@example.com", "display_name": "Юрист 2", "role": "lawyer"}
```

- `email` is trimmed and lowercased; it must look like `name@domain.tld` and
  have at most 254 characters.
- `display_name`: spaces are collapsed; 1 to 100 characters. It is the name
  the user sees in the chat.
- `role`: `lawyer` or `psychologist`.

Answer `201`, with `Cache-Control: no-store`:

```json
{
  "specialist": {
    "id": "…", "email": "aap.new-lawyer@example.com", "role": "lawyer",
    "display_name": "Юрист 2", "is_active": true, "created_at": "…"
  },
  "temporary_password": "…"
}
```

| Status | When |
|---|---|
| `422` | Not the expected JSON, or a `role` other than the two (checked before the token) |
| `401` | No token or Supabase Auth rejects it |
| `503` | Supabase did not answer while checking the token or the `admins` row |
| `403` | The caller has no row in `admins`. Nothing is created |
| `422` | Invalid email, or a name that is empty or longer than 100 characters |
| `409` | An auth account with this email already exists |
| `422` | Supabase Auth rejected the email (`400` or `422` without a known code) |
| `503` | Supabase failed while creating the account or the row. The log line holds only the status code and, if the cleanup failed, the auth account ID |
| `201` | Created |

What happens:

1. A temporary password of 20 characters is generated with `secrets`, with at
   least one lowercase letter, one uppercase letter, one digit and one of
   `-_.!@#%^*`.
2. `POST /auth/v1/admin/users` with the secret key: the email, the password,
   `email_confirm: true` and `user_metadata: {"must_change_password": true}`.
3. `POST /rest/v1/rpc/create_specialist_row` with `admin_id`, `user_id`,
   `role` and `display_name`. The function checks the admin again, refuses an
   account that is already a user or an admin, and inserts the row; a trigger
   writes `specialist_created` to `audit_events` with the admin's ID.
4. If step 3 fails, the auth account is deleted again.

The service keeps no copy of the password and logs neither the password nor
the email. The specialist web reads `must_change_password` from the session
and asks for a new password at the first sign-in, then sets the flag to
`false` in the same `updateUser` call. The user can edit `user_metadata`, so
the flag decides only whether that screen is shown, never access.

### GET /health

`200 {"status": "ok"}`. Does not check the database, Gemini or the model.

### GET /warmup

Loads the embedding model by computing one vector, then answers
`200 {"status": "ok"}`. Needs no token and sends nothing to Supabase or
Gemini.

## 2. Supabase

The clients use the Supabase JavaScript client with the publishable key.
Signed in, they act as the `authenticated` role; `anon` has no table access.
Table access is direct (`select`, `insert`, `update`), limited by RLS and
column privileges ([database.md](database.md), Section 4).

### Auth

| Client | How it signs in |
|---|---|
| Mobile app | `signInAnonymously()`, then `register_user` or `recover_access` |
| Specialist web | `signInWithPassword(email, password)` |

### Functions that clients call (`/rest/v1/rpc/...`)

All are `SECURITY DEFINER` with `search_path = ''` and are granted only to
`authenticated`.

| Function | Arguments | Returns | Who | Errors (SQLSTATE) |
|---|---|---|---|---|
| `register_user` | `phrase text` | `text`: the new `public_id`, 12 characters of Crockford base32 | Anonymous session without a `users` row | `42501` not anonymous or already registered; `22023` the phrase is not six words of 3 to 8 Latin letters |
| `recover_access` | `public_id text`, `phrase text` | `'ok'`, `'invalid'` or `'locked'` | Anonymous session without a `users` row, on the new device | `42501` as above. `invalid` is the same for an unknown ID and a wrong phrase; `locked` after 5 failures for the ID in 15 minutes |
| `delete_request` | `request_id uuid` | nothing | User, own request | `42501` not a user; `P0002` no such own request |
| `delete_my_account` | none | nothing | User with an anonymous auth account | `42501` |

`public_id` is accepted in any case and with any separators: everything but
letters and digits is removed and the rest is uppercased. The phrase is
lowercased and its spaces are collapsed. Neither is ever returned or put in
an error.

### Functions only for the secret key

| Function | Used by | What it does |
|---|---|---|
| `match_law_chunks(query_embedding vector(384), match_count int default 5)` | `/ask` | The nearest articles to a vector, one row per article with its best part, at most 20 |
| `create_specialist_row(admin_id, user_id, role, display_name)` | `/admin/specialists` | The `specialists` row for a new auth account, with the audit entry |

The service also reads `settings` (the prompts) and `admins` (the admin check)
through `/rest/v1` with the secret key.

### Realtime

Postgres Changes on the publication `supabase_realtime`, which holds
`requests` and `messages` and sends only INSERT and UPDATE. The clients
subscribe to INSERT on `messages` with `request_id=eq.<id>` and UPDATE on
`requests` with `id=eq.<id>`. Realtime checks the subscriber's SELECT policy
for every row it sends. Clients send no events on these channels.
