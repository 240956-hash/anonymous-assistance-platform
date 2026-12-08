# supabase

Database schema, Row Level Security policies and migrations for Supabase
(PostgreSQL, anonymous sign-in, Realtime, pgvector).

Owner: Omar Aktoty. Supabase CLI and the first migration are added in AAP-39,
RLS policies in AAP-40.

## Test specialist accounts (AAP-44)

Two test accounts sign in with email and password. They are fictional and
exist only in the Supabase project, never in the repository.

| Email | Role in `specialists` |
|---|---|
| `aap.lawyer@example.com` | `lawyer` |
| `aap.psychologist@example.com` | `psychologist` |

- Created in Supabase: Authentication → Users → Add user, with Auto Confirm.
  The passwords are kept in the team's password manager and are never written
  to the repository, chats or task comments.
- Each account has a row in `specialists` with its role and `is_active = true`,
  added by the project owner with SQL. No client can add itself as a
  specialist (AAP-40); the create-specialist function comes in AAP-48.
- Check: `mobile/scripts/check-specialist.mjs` (instructions at its top).
