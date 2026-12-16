# Anonymous Assistance Platform

Diploma project, Astana IT University: *Development of a Platform for Legal and
Psychotherapeutic Assistance for Victims of Domestic Violence, with an Enhanced
Level of Anonymity*.

An Android app disguised as a calculator. A secret code opens the platform;
users sign in anonymously with a random ID and a secret phrase, without a phone
number or email. The app offers SOS with three urgency levels, a map of crisis
centres and shelters in Astana, offline guides for five situations, an AI lawyer
answering with articles of Kazakhstan law, a chat with a psychologist or a
lawyer, and a quick exit button on every screen.

This is an academic prototype, not an operational support service. Specialists
are test accounts. Use fictional data only.

## Structure

| Folder | Contents | Owner |
|---|---|---|
| `mobile/` | Android app, React Native (Expo) | Kuan Akerke |
| `admin-web/` | Specialist web workspace, React (Vercel) | Kuan Akerke |
| `supabase/` | Schema, RLS policies, migrations | Omar Aktoty |
| `ai-service/` | AI lawyer, FastAPI + RAG (Render) | Omar Aktoty |
| `docs/` | Architecture, threat model, testing | Sadykov Danial |

Each folder has its own README with setup steps and an `.env.example`.

## Stack

- Supabase: PostgreSQL, Row Level Security, anonymous sign-in, Realtime, pgvector
- Mobile: React Native with Expo, APK built with EAS and published in GitHub Releases
- AI lawyer: FastAPI, retrieval over laws from adilet.zan.kz, LLM via Gemini (any OpenAI-compatible API)
- Specialist web: React on Vercel

## Keys

The Supabase publishable key goes to `mobile/.env` and `admin-web/.env`.
The Supabase secret key and the LLM key go only to `ai-service/.env` and
GitHub Secrets, never into the app. `.env` files are not committed.

## CI

GitHub Actions checks every pull request to `main` and every push to `main`
(`.github/workflows/ci.yml`): lint, type check and unit tests of `mobile/`,
unit tests of `ai-service/`, and all Supabase migrations applied to an empty
local database. These checks use no secrets and never touch the live Supabase
project. How to run them locally: `CONTRIBUTING.md`.

The integration checks (`.github/workflows/integration.yml`) run the
`mobile/scripts/check-*.mjs` scripts against the live Supabase project and
create test accounts there, so they run only by hand (Actions → Integration
checks → Run workflow). They need these repository secrets in Settings →
Secrets and variables → Actions. The values are never written to the
repository.

| Secret | What it holds |
|---|---|
| `SUPABASE_URL` | URL of the Supabase project |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key of the project, never the secret key |
| `TEST_LAWYER_PASSWORD` | Password of the test lawyer `aap.lawyer@example.com` |
| `TEST_PSYCHOLOGIST_PASSWORD` | Password of the test psychologist `aap.psychologist@example.com` |
| `AI_LAWYER_URL` | Address of the AI lawyer on Render, without a path |

## History

The first prototype was built on Django. It is preserved in the tag
`django-prototype`; the stack change was agreed with the supervisor.

## Links

- Tasks: https://240956.youtrack.cloud/projects/AAP
- Process: `CONTRIBUTING.md`
- Security: `SECURITY.md`, `docs/security/threat-model.md`
