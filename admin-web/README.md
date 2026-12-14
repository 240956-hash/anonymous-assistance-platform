# admin-web

Web workspace for specialists (psychologist, lawyer) and, later, the admin.
Vite, React and TypeScript with `@supabase/supabase-js`, no UI library.
Deployment to Vercel comes later.

Owner: Kuan Akerke. Built in AAP-74, admin screens in AAP-76.

## Run locally

Node 20.19+ or 22.12+ (the team uses Node 24).

```sh
cd admin-web
cp .env.example .env   # fill in both values, see below
npm install
npm run dev            # http://localhost:5173
```

`.env` needs two values, the same as in `mobile/.env`:

| admin-web/.env | mobile/.env |
|---|---|
| `VITE_SUPABASE_URL` | `EXPO_PUBLIC_SUPABASE_URL` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

Only the publishable key (`sb_publishable_…`) belongs here. Every `VITE_`
variable ends up in the public bundle, so the secret key never goes into this
file, and the app refuses to start with one. `.env` is not committed.

Open the app at `http://localhost`, not at a LAN address: message IDs come
from `crypto.randomUUID()`, which browsers offer only on HTTPS and localhost.

Other scripts:

- `npm run build`: type check and production build into `dist/`
- `npm run typecheck`: type check only
- `npm run lint`: oxlint
- `npm run preview`: serve the built `dist/`

## Test accounts

| Email | Role |
|---|---|
| `aap.lawyer@example.com` | lawyer |
| `aap.psychologist@example.com` | psychologist |

The passwords are in the team's password manager. Never write them to the
repository, chats or task comments. How the accounts were created:
`supabase/README.md`.

## What it does

- **Sign-in** with email and password. Only an account with an active row in
  `specialists` gets in; anyone else sees «Нет доступа» and is signed out at
  once. The session is kept in `sessionStorage`: closing the tab or the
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

## Privacy rules

- Nothing is written to the console. Errors are shown as fixed texts, never
  as server messages.
- No export, download or "copy the whole chat".
- The user appears only as «Пользователь». Queries never request `user_id`
  or `author_id`, and Realtime events are cut down to the fields on screen.
- Texts are rendered as plain text: React escaping, no raw HTML (threat X5).
- The open request is kept in memory, not in the address bar or the browser
  history.
