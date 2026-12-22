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
  specialist (AAP-40). New specialists are created by the admin through the
  AI lawyer service (AAP-48, below).
- Check: `mobile/scripts/check-specialist.mjs` (instructions at its top).

## Admin data (AAP-48)

- `settings`: the two prompts of the AI lawyer, `ai_lawyer_system_prompt` and
  `ai_lawyer_rewrite_prompt`. Only the admin reads them and changes `value`;
  `version` and `updated_at` follow each change. The AI lawyer service reads
  them with the secret key (`ai-service/README.md`). The initial values are
  the built-in prompts of `ai-service/app/llm.py`, character for character.
- Specialists are created by `POST /admin/specialists` of the AI lawyer
  service, which calls `create_specialist_row`. Only service_role may call
  that function.
- `settings_history`: every text a prompt had before a change, with its
  version, the time of the change and the admin who made it. Only the admin
  reads it; only a trigger on `settings` writes it.
- `audit_events.actor_id`: the admin who created, changed or deleted a
  specialist, or changed a setting. `audit_events.details`: for a setting
  change (`setting_changed`) the key and the new version, never the text.
  Access rules: `docs/security/roles.md`.

### Database tests

pgTAP tests are in `tests/database`. Each file runs in a transaction that is
rolled back. With Docker running:

```sh
supabase db start   # applies every migration to an empty local database
supabase test db
supabase stop --no-backup
```

### After merging AAP-48

The three migrations are not applied to the project by the merge. Run from the
repository root on `main`:

```sh
supabase login                                   # once per computer
supabase link --project-ref <project-ref>        # Settings → General → Project ID
supabase db push --dry-run                       # must list only the three AAP-48 files:
                                                 #   20261221120000_settings_prompts.sql
                                                 #   20261221120100_create_specialist_audit.sql
                                                 #   20261221120200_settings_history.sql
supabase db push
```

Then check in the SQL editor:

```sql
select key, version, updated_at from public.settings;          -- 2 rows, version 1
select count(*) from public.audit_events where actor_id is not null;  -- 0
select count(*) from public.settings_history;                  -- 0
select has_function_privilege('authenticated',
  'public.create_specialist_row(uuid, uuid, public.specialist_role, text)', 'execute');  -- false
```

The order of the push and the deploy of the AI lawyer service does not matter:
without the table the service answers with its built-in prompts, which are the
same text, and `POST /admin/specialists` returns `503` until the push.

To create an admin, if there is none yet: Authentication → Users → Add user
(with Auto Confirm), then
`insert into public.admins (user_id) values ('<user id>');`. The admin's
password goes to the team's password manager, like the specialists' ones.

## Admin section of the specialist web (AAP-76)

`20261222120000_admins_read_own_row.sql` lets an admin read their own row in
`admins` (only the `user_id` column), so that the specialist web opens the
admin section only for admins. Other accounts read nothing there, and no
client writes the table (`docs/security/roles.md`, rows 29 and 37;
`tests/database/admins_read_own.test.sql`).

After merging AAP-76, apply it like the AAP-48 ones above:
`supabase db push --dry-run` must list only this file, then `supabase db push`.
Check in the SQL editor:

```sql
select has_column_privilege('authenticated', 'public.admins', 'user_id', 'select');  -- true
select has_table_privilege('authenticated', 'public.admins', 'insert');              -- false
select policyname from pg_policies where tablename = 'admins';                       -- admins_select_own
```

Until the push the web treats every account as not an admin: specialists
sign in as before, and the admin gets «Нет доступа».
