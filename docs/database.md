# Database

The Supabase PostgreSQL database: tables, who reads and writes them, server
functions and triggers, how data is deleted and what Realtime sends. It
describes the 17 migrations in `supabase/migrations` in `main` (commit
`a4b47c8`, last migration `20261222140000_admins_read_own_row.sql`). The
access matrix with every role and the test cases is
[security/roles.md](security/roles.md); this file summarises it and adds the
schema.

## 1. Schemas and extensions

| Schema | What is in it | Exposed through the API |
|---|---|---|
| `public` | All tables of the platform and the functions that clients or the AI lawyer service call | yes |
| `private` | Role helpers, trigger functions, retention, `recovery_attempts` | no. `authenticated` has `usage` only to run the three role helpers inside policies |
| `extensions` | `vector` (pgvector, created in `law_chunks`) and pgcrypto (`crypt`, `gen_salt`, `digest`, `gen_random_bytes`). pgcrypto is enabled by default on Supabase, so no migration creates it; the CI job `migrations` applies every migration to an empty database of the Supabase CLI without creating it | no |
| `cron` | `pg_cron`, created in `data_deletion` | no |

The local database of the Supabase CLI uses PostgreSQL 17
(`supabase/config.jsonc`).

Anonymous sign-ins are enabled on the project (checked on 2026-12-23). In the
local `supabase/config.jsonc` they are off (`enable_anonymous_sign_ins: false`).

## 2. Migrations

| File | Task | What it adds |
|---|---|---|
| `20261205220046_initial_schema.sql` | AAP-39 | Types, `users`, `specialists`, `requests`, `messages`, `audit_events`; RLS on, no policies |
| `20261207140030_rls_policies.sql` | AAP-40 | `admins`, `private` role helpers, policies and column privileges |
| `20261207140303_table_grants.sql` | AAP-40 | Explicit table privileges for `authenticated` and `service_role` |
| `20261207205032_anonymous_registration.sql` | AAP-41 | `register_user`, `recover_access`, `private.recovery_attempts` |
| `20261207211214_hide_recovery_hash.sql` | AAP-41 | `users.recovery_hash` hidden from clients |
| `20261207215736_content_tables.sql` | AAP-42 | `safe_points`, `guides`, `resources` |
| `20261208092301_requests_and_chat.sql` | AAP-43 | Assignment, status flow, `messages.client_id`, Realtime |
| `20261208094251_safe_points_confidential_address.sql` | AAP-42 | Help points without address and coordinates |
| `20261209225317_data_deletion.sql` | AAP-47 | `delete_request`, `delete_my_account`, nightly retention |
| `20261211213306_law_chunks.sql` | AAP-45 | `law_chunks`, `match_law_chunks` |
| `20261213222338_law_chunk_parts.sql` | AAP-45 | Articles stored in parts |
| `20261221120000_settings_prompts.sql` | AAP-48 | `settings` with the two prompts |
| `20261221120100_create_specialist_audit.sql` | AAP-48 | `audit_events.actor_id`, `create_specialist_row`, audit of `specialists` |
| `20261221120200_settings_history.sql` | AAP-48 | `audit_events.details`, `settings_history` |
| `20261222120000_realtime_no_delete.sql` | AAP-80 | Realtime sends only INSERT and UPDATE |
| `20261222130000_guides_content.sql` | AAP-55 | Texts of the five guides in Russian |
| `20261222140000_admins_read_own_row.sql` | AAP-76 | An admin reads their own row in `admins` |
| `20261224130000_specialists_no_delete.sql` | AAP-82 | The admin cannot delete rows of `specialists` |

A merge does not apply migrations to the project: the owner runs
`supabase db push --remote` (`supabase/README.md`).

## 3. Tables

```mermaid
erDiagram
  AUTH_USERS ||--o| USERS : "id (cascade)"
  AUTH_USERS ||--o| SPECIALISTS : "user_id (cascade)"
  AUTH_USERS ||--o| ADMINS : "user_id (cascade)"
  USERS ||--o{ REQUESTS : "user_id (cascade, on update cascade)"
  SPECIALISTS |o--o{ REQUESTS : "specialist_id (set null)"
  REQUESTS ||--o{ MESSAGES : "request_id (cascade)"
  SETTINGS ||--o{ SETTINGS_HISTORY : "key (trigger, no FK)"
```

`audit_events`, `safe_points`, `guides`, `resources`, `law_chunks` and
`private.recovery_attempts` have no foreign keys. `messages.author_id` and
`audit_events.actor_id` are plain UUIDs without a foreign key.

### Accounts

| Table | Columns | Notes |
|---|---|---|
| `users` | `id` (= `auth.users.id`), `public_id` (unique), `recovery_hash`, `created_at` | One row per registered app user. `public_id`: 12 random characters of Crockford base32 (60 bits), not related to `id`. `recovery_hash`: bcrypt (cost 10) of the normalised six-word phrase |
| `specialists` | `id`, `user_id` (unique, = `auth.users.id`), `role` (`psychologist`, `lawyer`), `display_name`, `is_active` (default true), `created_at` | Created only through `create_specialist_row` |
| `admins` | `user_id` (= `auth.users.id`), `created_at` | Written only with the secret key or SQL |
| `private.recovery_attempts` | `id`, `public_id_hash` (SHA-256 of the ID), `attempted_at` | Failed recovery attempts |

### Requests and chat

| Table | Columns | Notes |
|---|---|---|
| `requests` | `id`, `user_id`, `category` (`legal`, `psych`), `text` (1 to 5000), `status` (`new`, `in_progress`, `answered`, `closed`), `specialist_id`, `created_at`, `closed_at` | `status`, `specialist_id` and `closed_at` are set by the server on insert |
| `messages` | `id`, `request_id`, `author_id`, `author_role` (`user`, `specialist`), `text` (1 to 5000), `created_at`, `client_id` | Unique (`author_id`, `client_id`): a resent message is not duplicated; clients insert with `ON CONFLICT DO NOTHING` |
| `audit_events` | `id`, `operation`, `object_id`, `created_at`, `actor_id`, `details` (JSON object or null) | Operations: `request_deleted`, `account_deleted`, `specialist_created`, `specialist_updated`, `specialist_deleted`, `setting_changed`. Never a request, message or prompt text |

### Content

| Table | Columns | Notes |
|---|---|---|
| `safe_points` | `type` (`crisis_centre`, `shelter`, `support_centre`), `name`, `address`, `phone`, `hours`, `lat`, `lng`, `source`, `verified_at`, `is_active`, timestamps | A point with a confidential address has no address and no coordinates (constraints `safe_points_coordinates_together`, `safe_points_hidden_address_no_map`) |
| `guides` | `situation` (five values), `language` (`ru`, `kk`, `en`), `steps` (3 to 7 non-empty), `source`, `is_published`, timestamps | Unique (`situation`, `language`). Five Russian guides are seeded by AAP-55 |
| `resources` | `type` (`podcast`, `book`, `article`), `title`, `description`, `url` (`http(s)://`), `language`, `is_published`, timestamps | |

`updated_at` of the three content tables is set by a trigger on every change,
so the app can refresh its offline copy.

### AI lawyer

| Table | Columns | Notes |
|---|---|---|
| `law_chunks` | `id`, `law_name`, `law_url` (`https://adilet.zan.kz/...`), `edition_date`, `article`, `part` (1 to 100), `title`, `text`, `content_hash`, `embedding vector(384)`, `updated_at` | Unique (`law_name`, `article`, `part`). HNSW index with cosine distance. Written by `ai-service/scripts/ingest_laws.py`. On the project: 112 rows (checked on 2026-12-23), as many as the parts in the law files |
| `settings` | `key` (primary key), `value` (1 to 20,000 characters), `version`, `updated_at` | Two rows: `ai_lawyer_system_prompt`, `ai_lawyer_rewrite_prompt` |
| `settings_history` | `key`, `version`, `value`, `changed_at`, `actor_id` | Primary key (`key`, `version`). One row per replaced text |

## 4. Access

Every table has RLS enabled, and every table has explicit privileges: this
project grants nothing to the API roles by default. `anon` has no privilege on
any table. Policies find the caller's role through three `SECURITY DEFINER`
helpers in `private`: `is_admin()`, `current_specialist_id()` (only an active
specialist) and `is_app_user()`. Roles never come from `user_metadata`.
`service_role` (the secret key, only in the AI lawyer service) bypasses RLS.

Who reads and writes what from a client (`authenticated`):

| Table | User (app) | Specialist (web) | Admin (web) | Policies |
|---|---|---|---|---|
| `users` | Reads own row: `id`, `public_id`, `created_at` | none | none | `users_select_own` |
| `specialists` | none | Reads own row | Reads all; updates `role`, `display_name`, `is_active`. No DELETE: the admin switches a specialist off (Section 5) | `specialists_select`, `specialists_update_admin` |
| `admins` | none | none | Reads own row, `user_id` only | `admins_select_own` |
| `requests` | Reads and inserts own; updates `status` of own only to `closed` | Reads assigned; updates `status` of assigned | none | `requests_select`, `requests_insert_user`, `requests_close_user`, `requests_update_specialist` |
| `messages` | Reads and inserts in own requests as `user` | Reads and inserts in assigned requests as `specialist` | none | `messages_select`, `messages_insert` |
| `audit_events` | none | none | Reads all | `audit_events_select_admin` |
| `safe_points` | Reads active | Reads active | Reads, inserts, updates, deletes all | `safe_points_select`, `safe_points_{insert,update,delete}_admin` |
| `guides`, `resources` | Reads published | Reads published | Reads, inserts, updates, deletes all | `guides_*`, `resources_*` as above |
| `law_chunks` | none | none | none | none; only `service_role` |
| `settings` | none | none | Reads; updates `value` only | `settings_select_admin`, `settings_update_admin` |
| `settings_history` | none | none | Reads | `settings_history_select_admin` |
| `private.recovery_attempts` | none | none | none | not exposed |

Further limits:

- **Column privileges** stop what RLS cannot: clients never read
  `users.recovery_hash`, a specialist or user can change only
  `requests.status`, and the admin cannot change `specialists.user_id`.
- **Nobody deletes or edits a message** from a client, and no client inserts
  into `specialists`, `admins`, `audit_events` or `settings_history`, deletes
  `specialists` rows, or adds or deletes `settings` rows.
- **The admin has no access to requests and messages.** Assignment is
  automatic, so the admin does not need them (threat S5 in
  [security/threat-model.md](security/threat-model.md)).
- **Content without a role:** between the anonymous sign-in and
  `register_user` the session is `authenticated` but not a user, so it can
  read published content and call the registration and recovery functions,
  but it cannot create requests (`requests_insert_user` checks
  `is_app_user()`).
- **One role per account** is checked only by `create_specialist_row` (the new
  account is not a user or an admin); there is no constraint across the
  tables.

## 5. Server logic

### Functions

| Function | Called by | What it does |
|---|---|---|
| `public.register_user(phrase)` | App | Creates the `users` row, returns `public_id` |
| `public.recover_access(public_id, phrase)` | App | Moves the account to the caller's auth account; `ok`, `invalid` or `locked` |
| `public.delete_request(request_id)` | App | Deletes an own request with its messages; audit `request_deleted` |
| `public.delete_my_account()` | App | Deletes the anonymous auth account and with it all data; audit `account_deleted` |
| `public.match_law_chunks(vector, count)` | `service_role` | Nearest articles, one row per article |
| `public.create_specialist_row(admin_id, user_id, role, display_name)` | `service_role` | `specialists` row with the admin as the audit actor |
| `private.run_retention()` | pg_cron | Nightly deletion, Section 6 |

The client functions are described with their errors in [api.md](api.md),
Section 2.

### Triggers

| Table | Trigger | Effect |
|---|---|---|
| `requests` | `requests_check_text`, before insert | Text length checked without putting the text in the error |
| `requests` | `requests_set_server_fields`, before insert | `status = new`, `closed_at = null`, `specialist_id` = the active specialist of the matching role with the fewest open requests, or null |
| `requests` | `requests_check_transition`, before update | Allowed: new → in_progress, answered, closed; in_progress → answered, closed; answered → in_progress, closed. Closed is final; closing sets `closed_at` |
| `messages` | `messages_check_text`, `messages_before_insert` | Text length; no messages in a closed request |
| `messages` | `messages_update_status`, after insert | A specialist reply sets `answered`; a user message after an answer sets `in_progress` |
| `specialists` | `specialists_reassign`, after insert or update of `is_active` | A new or activated specialist takes waiting requests of their category; a deactivated one hands open requests to another |
| `specialists` | `specialists_audit`, after insert, update, delete | `specialist_created`, `specialist_updated`, `specialist_deleted` with the actor |
| `settings` | `settings_before_update` | Keeps the key; raises `version` and sets `updated_at` only when `value` changes |
| `settings` | `settings_after_update`, when `value` changes | Old text to `settings_history`; `setting_changed` to `audit_events` with `details = {key, version}` |
| `safe_points`, `guides`, `resources` | `*_updated_at` | `updated_at = now()` |

### Switching a specialist off

The admin cannot delete a specialist: `authenticated` has no `DELETE` on
`specialists` (AAP-82), because deleting the row would leave their open
requests without a specialist. The admin section of the specialist web has only
«Выключить» and «Включить», which set `specialists.is_active`
(`admin-web/src/lib/specialists.ts`). What the trigger `specialists_reassign`
and the policies then do:

- **Switching off** (`is_active` from true to false): every request of this
  specialist whose status is not `closed` gets
  `specialist_id = private.pick_specialist(category)`, the active specialist
  of the same role with the fewest open requests (on a tie, the one created
  first). If there is no such specialist, `specialist_id` becomes null and the
  request waits. The status and the messages do not change, so the new
  specialist sees the whole conversation, including the replies of the
  previous one. Closed requests stay linked to the switched-off specialist.
- **Access of the switched-off specialist** ends at once:
  `current_specialist_id()` returns only an active specialist, so they read no
  requests or messages, only their own row in `specialists`, and the
  specialist web gives them no access.
- **Switching on**, and also a new specialist: they take every waiting request
  of their category (`specialist_id` null, not closed). Requests that went to
  another specialist when they were switched off do not come back.
- Each switch writes `specialist_updated` to `audit_events` with the admin.

The confirmation dialog of the web says that open requests go to another
active specialist of the same role; when there is none, they wait as above.

### Audit actor

The audit actor is `auth.uid()`, or, inside `create_specialist_row` called with
the secret key, the admin ID it was given (a transaction-local setting
`app.actor_id`). A change made with SQL or with the secret key elsewhere has no
actor.

### Admins, settings and the history of prompts

- An admin is added by the project owner: an auth account in the dashboard,
  then `insert into public.admins (user_id) values (...)`. The project has one
  admin (checked on 2026-12-23).
- `settings` holds the two prompts of the AI lawyer. Its rows are added only
  by migrations; the initial values are character for character the built-in
  prompts of `ai-service/app/llm.py` (`ai-service/tests/test_prompts.py`
  compares them).
- The admin changes `value` from the admin section of the specialist web. The
  trigger raises `version`, keeps the replaced text in `settings_history`
  with its version, the time and the admin, and writes `setting_changed` with
  the key and the new version, without the text. Saving the same text again
  changes nothing.
- The AI lawyer service reads both prompts with the secret key at most once in
  5 minutes ([ai-lawyer.md](ai-lawyer.md), Section 5).

## 6. Deletion

| What is deleted | How | What goes with it |
|---|---|---|
| One request | `delete_request(id)`, by its user | Its messages (FK cascade). Audit `request_deleted` with the request ID, no actor |
| An account | `delete_my_account()`, by the user; only anonymous auth accounts | The `users` row, all its requests and their messages, including the specialist's replies (FK cascade from `auth.users`). Audit `account_deleted` without ID or actor |
| The old device's account | `recover_access` on success | Only the old anonymous auth account, which has no data left: the `users` row has moved to the new one |
| Closed requests | `run_retention()`, every night at 03:20 UTC, 08:20 in Astana (UTC+5) (`cron.schedule('aap-retention', '20 3 * * *', ...)`) | Requests closed more than 30 days ago, with their messages. No audit entry |
| Recovery attempts | `run_retention()` and every `recover_access` call | Rows older than a day |
| Anonymous sign-ins that never registered | `run_retention()` | Auth accounts with `is_anonymous`, older than 7 days and without a `users` row |
| A specialist | Not from a client: the admin switches them off (Section 5). Only `service_role` or SQL can delete the row | `requests.specialist_id` becomes null (`on delete set null`), so open requests are left without a specialist. Audit `specialist_deleted`, no actor |
| A specialist's or admin's auth account | Supabase dashboard or Auth admin API | The `specialists` or `admins` row (FK cascade); for a specialist, the same as in the row above |
| Law articles | `ingest_laws.py` | Rows of articles that disappeared from the law files |

pg_cron runs schedules in the time zone `cron.timezone`, which is GMT by
default ([pg_cron README](https://github.com/citusdata/pg_cron), checked on
2026-12-23). The migrations do not change it, and the Supabase documentation
([Cron](https://supabase.com/docs/guides/cron)) names no other zone. On the
project `show cron.timezone;` returns GMT (checked on 2026-12-23), so the job
runs at 03:20 UTC.

The app never deletes rows directly; there is no `DELETE` privilege on
`requests` or `messages` for clients.

What is not deleted by any code: `audit_events`, `settings_history` and the
`specialists` rows of switched-off specialists. Their retention periods are an
open question (below). Provider backups and questions
already sent to Gemini are outside the database
([security/threat-model.md](security/threat-model.md), I6).

## 7. Realtime

- The publication `supabase_realtime` holds only `requests` and `messages`
  (AAP-43) and sends only INSERT and UPDATE (AAP-80):
  `alter publication supabase_realtime set (publish = 'insert, update')`.
- Realtime checks the subscriber's SELECT policy for every INSERT and UPDATE
  it sends, so a user receives only their own rows and a specialist only
  assigned ones. The admin receives nothing.
- Realtime does not check RLS for DELETE events, so they are not sent at all.
  The setting is for the whole publication: a table added later also sends no
  DELETE events. A deleted request leaves the screens on the next load.
- `settings`, `settings_history`, `admins` and the content tables are not in
  the publication.

## 8. Tests

| Test | What it checks | Where it runs |
|---|---|---|
| `supabase/tests/database/admin_data.test.sql` (70 checks) | Access to `settings` and `settings_history`, `create_specialist_row`, who may delete `specialists` rows, audit of specialists and settings | `supabase test db`, CI job `migrations` |
| `supabase/tests/database/admins_read_own.test.sql` (12 checks) | Reading and writing `admins` | same |
| `supabase/tests/database/realtime.test.sql` (5 checks) | What the publication sends and which tables it holds | same |
| CI job `migrations` | Every migration applies to an empty database | CI |
| `mobile/scripts/check-auth.mjs`, `check-chat.mjs`, `check-deletion.mjs`, `check-specialist.mjs` | Registration and recovery, chat and Realtime, deletion, the specialist side, on the live project | Integration checks, by hand |

The full access matrix in [security/roles.md](security/roles.md), Section 5,
is checked against the project in AAP-60; at the time of writing roles.md
says it has not been run yet.

## Open questions

1. **Retention periods, for the supervisor.** The code keeps closed requests
   for 30 days after closing, anonymous sign-ins without registration for
   7 days and failed recovery attempts for a day. `audit_events` and
   `settings_history` have no period and are never deleted. All these periods
   need the supervisor's approval, and the last two need a period of their own.
