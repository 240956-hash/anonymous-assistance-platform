# admin-web

Web workspace for specialists (psychologist, lawyer) and the admin.
Vite, React and TypeScript with `@supabase/supabase-js`, no UI library.
Deployment to Vercel comes later (see "Vercel" below).

Owner: Kuan Akerke. Built in AAP-74, admin screens in AAP-76.

## Run locally

Node 20.19+ or 22.12+ (the team uses Node 24).

```sh
cd admin-web
cp .env.example .env   # fill in the values, see below
npm install
npm run dev            # http://localhost:5173
```

`.env` needs two values, the same as in `mobile/.env`:

| admin-web/.env | mobile/.env |
|---|---|
| `VITE_SUPABASE_URL` | `EXPO_PUBLIC_SUPABASE_URL` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

and, for the admin section, the address of the AI lawyer service:

| admin-web/.env | Value |
|---|---|
| `VITE_AI_SERVICE_URL` | The Render address of `ai-service`, the same as `EXPO_PUBLIC_AI_SERVICE_URL` in `mobile/.env`, without a trailing slash. For a local service `http://localhost:8000`. |

Without `VITE_AI_SERVICE_URL` everything works except creating specialists,
which then shows that the address is not set. Only `https://` addresses are
accepted, and `http://` only for `localhost`. The service answers the browser
only from the origins in its `ADMIN_WEB_ORIGINS` (`render.yaml`):
`http://localhost:5173` and `https://aap-admin-web.vercel.app`, so run the
local web on port 5173.

Only the publishable key (`sb_publishable_…`) belongs here. Every `VITE_`
variable ends up in the public bundle, so the secret key never goes into this
file, and the app refuses to start with one. `.env` is not committed.

Open the app at `http://localhost`, not at a LAN address: message IDs come
from `crypto.randomUUID()`, which browsers offer only on HTTPS and localhost.

Other scripts:

- `npm run build`: type check and production build into `dist/`
- `npm run typecheck`: type check only
- `npm run lint`: oxlint
- `npm test`: unit tests (Vitest, in Node, no browser and no network)
- `npm run preview`: serve the built `dist/`

CI (`.github/workflows/ci.yml`, job `admin-web`) runs `npm ci`, lint, the
unit tests and the build for every pull request to `main`, with the Node
version from `.nvmrc`.

## Test accounts

| Email | Role |
|---|---|
| `aap.lawyer@example.com` | lawyer |
| `aap.psychologist@example.com` | psychologist |

The admin account is created by the project owner (`supabase/README.md`, "To
create an admin").

The passwords are in the team's password manager. Never write them to the
repository, chats or task comments. How the accounts were created:
`supabase/README.md`.

## What it does

- **Sign-in** with email and password. Only an admin (a row in `admins`) or
  an account with an active row in `specialists` gets in; anyone else sees
  «Нет доступа» and is signed out at once. The session is kept in `sessionStorage`: closing the tab or the
  browser ends it, and each new tab signs in on its own. «Выйти» ends this
  session only; other sessions of the same account stay.
- **Request list**: the requests assigned to the specialist (RLS returns no
  others), with category, status, date and the start of the text, and a
  status filter.
- **Request screen**: the request text, the chat and a reply box. Each message
  gets a `client_id` that stays the same when sending it again, and is
  inserted with `ON CONFLICT DO NOTHING`, so a retry never makes a copy. New
  messages and status changes arrive through Realtime without a reload.
- **Status**: «Взять в работу» (new → in progress) and «Закрыть» (→ closed).
  The server sets «answered» after a reply and «in progress» after a new user
  message, and rejects any other transition; the screen then shows the
  current status and why the action failed.

- **Password change**: an account created by the admin through
  `POST /admin/specialists` has `must_change_password: true` in its user
  metadata. Such a specialist must replace the temporary password right after
  signing in, before anything else; «Выйти» is the only other way out. The
  change clears the flag. Accounts without the flag, such as the test
  accounts above, are not asked. Any specialist can change the password later
  with «Сменить пароль». The current password is checked first. The flag only
  decides whether the screen is shown; no access depends on it.

## Admin section (AAP-76)

After sign-in the web looks up the account in `admins` (an admin reads only
their own row, `supabase/README.md`). An admin sees only «Администрирование»
under `/admin/...`; the admin has no access to requests, so there is no
request list. A specialist sees no link to the section, and an `/admin/...`
address typed by hand shows «Нет доступа». This only decides what is shown:
RLS and the AI lawyer service check every admin action themselves.

| Address | What the admin does |
|---|---|
| `/admin/specialists` | List of specialists (name, role, on or off, date). Create one: email, name in the chat (1 to 100 characters) and role go to `POST /admin/specialists` of the AI lawyer service with the admin's own session token. The temporary password is shown once, with the warning to hand it over in person and not to keep it; it is kept only in the screen's memory and is gone after «Пароль передан, скрыть» or leaving the screen. Turn a specialist off (with a confirmation: their open requests go to another specialist) or on. |
| `/admin/prompts` | The two prompts of the AI lawyer from `settings`, with their version and the time of the last change. Saving asks for a confirmation and only replaces the version the admin edited: if someone saved another one meanwhile, the web says so and reloads. The history from `settings_history` is read-only. |
| `/admin/help-points` | Help points (`safe_points`): add, change, publish or hide, delete with a confirmation. «Адрес конфиденциальный» saves the point without address and coordinates. |
| `/admin/guides` | Guides: situation, language, 3 to 7 non-empty steps and a required source; one guide per situation and language. |
| `/admin/resources` | Podcasts, books and articles: title (up to 200 characters), description (up to 1000), an `http(s)://` link of up to 500 characters and the language. |

New help points, guides and resources are saved unpublished; the admin
publishes them after checking. The forms check the limits of the database
migrations before saving, and errors from the server are shown as fixed texts.

The first request to the AI lawyer service on the free Render plan can take up
to a minute while the service starts. If no answer comes, the web says that
the specialist may have been created and asks to refresh the list before
trying again.

## Vercel

`vercel.json` sends every address to `index.html`, so `/admin/...` opened
directly or after a reload works. In the Vercel project set the root directory
to `admin-web` and the three `VITE_` variables above for Production (and
Preview, if used). The project must be served at
`https://aap-admin-web.vercel.app`, or `ADMIN_WEB_ORIGINS` in `render.yaml`
must be changed to the real address; otherwise the browser blocks the calls to
the AI lawyer service.

## Privacy rules

- Nothing is written to the console. Errors are shown as fixed texts, never
  as server messages.
- No export, download or "copy the whole chat".
- The temporary password of a new specialist is never written to storage, the
  address or the console, and has no copy button.
- The user appears only as «Пользователь». Queries never request `user_id`
  or `author_id`, and Realtime events are cut down to the fields on screen.
- Texts are rendered as plain text: React escaping, no raw HTML (threat X5).
- The open request is kept in memory, not in the address bar or the browser
  history.
