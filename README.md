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
- AI lawyer: FastAPI, retrieval over laws from adilet.zan.kz, LLM via Groq
- Specialist web: React on Vercel

## Keys

The Supabase publishable key goes to `mobile/.env` and `admin-web/.env`.
The Supabase secret key and the LLM key go only to `ai-service/.env` and
GitHub Secrets, never into the app. `.env` files are not committed.

## History

The first prototype was built on Django. It is preserved in the tag
`django-prototype`; the stack change was agreed with the supervisor.

## Links

- Tasks: https://240956.youtrack.cloud/projects/AAP
- Process: `CONTRIBUTING.md`
- Security: `SECURITY.md`, `docs/security/threat-model.md`
