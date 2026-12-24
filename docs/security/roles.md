# Roles and access matrix

This document defines who may read and change each table in the Supabase
database. The RLS policies in `supabase/migrations` are written from it, and
AAP-60 checks them with the test matrix in Section 5. Threat IDs such as S1 and
X3 refer to `docs/security/threat-model.md`.

Status: interim revision of 24 December 2026. It describes the migrations in
`main` at commit `0162e09`, the changes of AAP-48: the `settings` table and
its history, the endpoint that creates specialists and the audit of specialist
and setting changes, of AAP-76: the admin reads their own row in
`admins`, and of AAP-82: the admin cannot delete rows of `specialists`. The
whole matrix is implemented. AAP-60 has not been run yet.

## 1. Roles

| Role | Who | Postgres role | How the role is determined |
|---|---|---|---|
| anon | Anyone without a session, holding only the publishable key | `anon` | No session |
| user | A person using the mobile app, signed in anonymously through Supabase | `authenticated` | A row in `users` with `id = auth.uid()` |
| specialist | A psychologist or lawyer who works on the requests assigned to them | `authenticated` | A row in `specialists` with `user_id = auth.uid()` and `is_active = true` |
| admin | Manages specialists, help points, guides, resources and settings | `authenticated` | A row in `admins` with `user_id = auth.uid()` |
| service_role | Server only: the AI lawyer service, which also creates specialists for the admin (Section 4) | `service_role` | The secret key. Bypasses RLS. |

### Rules

1. **Deny by default.** RLS is enabled on every table. Any operation that
   Section 2 does not allow is denied.
2. **Roles come only from server tables.** The specialist and admin roles are
   read only from `specialists` and `admins`, which users cannot change.
   Policies never use `user_metadata` or any other value that a user can edit
   (S2).
3. **One role per account.** The matrix assumes that an account is a user, a
   specialist or an admin, never more than one.
4. **anon has no access to any table.** The app always signs in anonymously
   before it reads or writes data. Between the sign-in and the registration the
   session has no role from the table above: in the database it can read only
   published content and call the registration and recovery functions.
5. **Privileged code checks the caller itself.** service_role and Postgres
   functions with `SECURITY DEFINER` act with more rights than the caller, so
   they check the caller themselves. The secret key is kept only in the
   environment variables of the AI lawyer service on Render. It never reaches
   the app or the specialist web (X4).
6. **Column limits need more than RLS.** RLS filters rows, not columns. Where a
   cell limits columns (`users.recovery_hash`, `requests.status`,
   `specialists.user_id`), column privileges enforce the limit.
7. **Role lookups inside policies.** Policies find the role through three
   `SECURITY DEFINER` helpers with a fixed `search_path`: `is_admin()`,
   `current_specialist_id()` and `is_app_user()`. They are in the `private`
   schema, which the API does not expose. Without them, RLS would hide the row
   in `admins` from every account but its own admin (AAP-76), and the check
   would always fail.

### Notation

- **current specialist**: the `id` of the `specialists` row with
  `user_id = auth.uid()` and `is_active = true`. A deactivated specialist keeps
  access only to their own row in `specialists`.
- **own request**: a request with `requests.user_id = auth.uid()`.
- **assigned request**: a request with `requests.specialist_id` = current
  specialist.
- **in own requests**, **in assigned requests**: a message whose `request_id`
  points to an own or an assigned request.
- **published row**: `is_active = true` in `safe_points`, `is_published = true`
  in `guides` and `resources`.

## 2. Table access

Each cell lists the operations a role may perform and the rows they apply to.
"—" means no access. "All" means every operation on every row.

| Table | anon | user | specialist | admin | service_role |
|---|---|---|---|---|---|
| `users` | — | SELECT: own row (`id = auth.uid()`), every column except `recovery_hash`<br>INSERT, UPDATE, DELETE: — (only through the functions in Section 4) | — | — | All |
| `specialists` | — | — | SELECT: own row (`user_id = auth.uid()`)<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>UPDATE: all rows, only `role`, `display_name` and `is_active`<br>INSERT: — (only through the create-specialist endpoint, Section 4)<br>DELETE: — | All |
| `admins` | — | — | — | SELECT: own row (`user_id = auth.uid()`), `user_id` column only<br>INSERT, UPDATE, DELETE: — | All |
| `requests` | — | SELECT: own requests<br>INSERT: own requests (`user_id = auth.uid()`), and the caller is a user<br>UPDATE: own requests, `status` column only, and only to `closed`<br>DELETE: own requests, only through the delete-request and delete-account functions | SELECT: assigned requests<br>UPDATE: assigned requests, `status` column only<br>INSERT, DELETE: — | — | All |
| `messages` | — | SELECT: in own requests<br>INSERT: in own requests that are not closed, with `author_id = auth.uid()` and `author_role = 'user'`<br>UPDATE, DELETE: — | SELECT: in assigned requests<br>INSERT: in assigned requests that are not closed, with `author_id = auth.uid()` and `author_role = 'specialist'`<br>UPDATE, DELETE: — | — | All |
| `audit_events` | — | — | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | All |
| `safe_points` | — | SELECT: published rows<br>INSERT, UPDATE, DELETE: — | SELECT: published rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `guides` | — | SELECT: published rows<br>INSERT, UPDATE, DELETE: — | SELECT: published rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `resources` | — | SELECT: published rows<br>INSERT, UPDATE, DELETE: — | SELECT: published rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `law_chunks` | — | — | — | — | All (AI lawyer service) |
| `settings` | — | — | — | SELECT: all rows<br>UPDATE: all rows, `value` column only<br>INSERT, DELETE: — | All (the AI lawyer service reads the prompts) |
| `settings_history` | — | — | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — (only the trigger on `settings` writes) | All |

### Notes by table

- **`users`.** The registration function creates the row with `public_id` and
  the `recovery_hash`. The hash never changes after that. The recovery function
  changes only `id`, to the auth account of the new device, and the
  delete-account function deletes the row (Section 4).
  `public_id` is the ID used for recovery: a random value that is not equal to
  `auth.uid()`. Specialists have no access to `users`, so they never see
  `public_id` and cannot lock a user out of recovery (X1). The API lets a
  specialist read the internal `requests.user_id` in assigned requests, but the
  specialist web neither requests nor shows it (S3).
- **`specialists`.** The admin adds specialists through the create-specialist
  endpoint (Section 4). The project owner can still add one with SQL; the
  audit then records it without an actor. Admin cannot change `user_id`,
  the link to the auth account. Otherwise an admin could point a specialist row
  at their own account and read that specialist's requests. Admin cannot
  delete a row either (AAP-82), because that would leave the specialist's open
  requests without a specialist. Admin switches the specialist off with
  `is_active` instead, and the open requests go to another one (Section 4).
- **`admins`.** One row per admin, keyed by `user_id`. Only service_role
  writes it. An admin reads only their own row, so that the specialist web can
  show the admin section to admins only (AAP-76); other accounts read nothing
  there. What the web shows is not a permission: every admin action is
  checked again by RLS or by the AI lawyer service.
- **`requests`.** When a request is created, the server sets `specialist_id`
  (automatic assignment, Section 4), the initial `status` and `closed_at`.
  Values the client sends for these columns never take effect. The only change
  a user can make is to close their own request. A trigger allows the
  transitions new → in_progress, answered or closed; in_progress → answered or
  closed; answered → in_progress or closed. Closed is final.
- **`requests` and `messages` for admin.** Admin has no access to requests or
  messages. Assignment is automatic, so admin does not need request texts.
  This is a deliberate minimisation of access. Residual: an admin can create a
  specialist account, sign in with it and receive new requests of its
  category (threat S5). Every creation and change of a specialist is
  written to `audit_events` with the admin's ID; beyond that, only
  organisational rules cover this.
- **`messages`.** `author_id = auth.uid()` stops a client from writing in
  someone else's name. A message has a `client_id` made by the author's client,
  and the server keeps one message per author and `client_id`, so sending it
  again does not make a copy. A reply of the specialist sets the request to
  answered, and a new user message sets it back to in_progress. Messages are
  never edited or deleted one by one. They are deleted together with their
  request or with the user's account (Section 4).
- **`audit_events`.** Only triggers and server functions write this table.
  Entries contain no request or message text. It records deletions by users:
  `request_deleted` with the request ID, and `account_deleted` without an ID.
  Both have no `actor_id`, so that a request is never linked to its user. A
  trigger on `specialists` records `specialist_created`, `specialist_updated`
  and `specialist_deleted` with the specialist's `id` and, in `actor_id`, the
  admin who made the change. A change or deletion made with SQL or with the
  secret key outside the create-specialist endpoint has no `actor_id`. The
  entry names no changed columns or values. A trigger on `settings` records
  `setting_changed` with the admin in `actor_id` and, in `details`, the key and
  the new version; the text itself goes only to `settings_history`.
- **`settings`.** Settings that the admin changes and the server reads. Now
  the two prompts of the AI lawyer: the answer prompt and the prompt that
  rewrites a question into legal terms. Rows are added only by migrations. The
  admin changes only `value`; a trigger then raises `version` and sets
  `updated_at`. Users and specialists cannot read the prompts, and the table is
  not in Realtime.
- **`settings_history`.** One row for every text that a change replaced: the
  key, the version that text had, the text, the time of the change and the
  admin who made it (`actor_id`, empty for a change made with SQL or the
  secret key). The same text saved again adds no row. Only the admin reads
  it, nobody changes or deletes it from a client, and it is not in Realtime.
- **`safe_points`, `guides`, `resources`.** Only admin writes them from a
  client. Published rows are open to every signed-in session. A help point with
  a confidential address has no address and no coordinates in the table (X7).
- **`law_chunks`.** Only the AI lawyer service reads and writes this table,
  with service_role. The search function `match_law_chunks` can also be called
  only by service_role.
- **`private.recovery_attempts`.** Failed recovery attempts for X1, in the
  schema that the API does not expose. It holds only a SHA-256 hash of the
  recovery ID and the time. No client role can read it.

## 3. Realtime

- The chat uses Realtime Postgres Changes on two tables: new rows in `messages`
  and status changes in `requests`. Events about request R reach only two
  people: the user who owns R and the specialist assigned to R.
- Nobody else receives them: not anon, not other users or specialists, and
  not admin.
- Realtime checks the SELECT policies of Section 2 for every subscriber before
  it sends a new or changed row. The channels themselves are not private, and
  there are no policies on them.
- Clients do not send events on these channels and ignore events that others
  send. A new message is written with INSERT on `messages`, which checks the
  policies in Section 2, and the event comes from that change. Otherwise a
  client could put a message with a false author into the channel.
- Realtime does not apply RLS to DELETE events
  ([Supabase documentation](https://supabase.com/docs/guides/realtime/postgres-changes)),
  so the `supabase_realtime` publication sends only INSERT and UPDATE (AAP-80).
  The setting is for the whole publication, which holds only `requests` and
  `messages`. Nobody receives an event when a request, a message or an account
  is deleted, and the app and the specialist web do not need one (X3).

## 4. Server functions

Each function runs either as a Postgres function with `SECURITY DEFINER` and
a fixed `search_path`, which needs no secret key, or in the AI lawyer service
with service_role. Only creating specialists runs in the service: it needs the
Auth admin API, which Postgres cannot call. Both kinds act with more rights
than the caller, so each function checks the caller itself. A caller that
fails the checks gets an error.

| Function | Runs as | Called by | Checks | Effect |
|---|---|---|---|---|
| Register user | Postgres, `SECURITY DEFINER` | The app, once, right after anonymous sign-in | The caller signed in anonymously and has no `users` row yet. A repeated call is rejected. | Creates the `users` row with a random `public_id` and a bcrypt hash of the phrase. Returns only the `public_id`. |
| Recover access | Postgres, `SECURITY DEFINER` | The app on a new device, from its anonymous session | The caller signed in anonymously and has no `users` row yet. `public_id` and the phrase against `recovery_hash` (bcrypt). At most 5 failed attempts per `public_id` per 15 minutes. The same error for an unknown ID and a wrong phrase (X1). | Moves the account, with its requests and messages, to the caller's auth account and deletes the old one, which signs out the old device. The `public_id` and the phrase stay the same. |
| Create specialist account (AAP-48) | `POST /admin/specialists` of the AI lawyer service, service_role. It calls the Postgres function `create_specialist_row`, which only service_role may execute. | Admin, from the admin section of the specialist web (AAP-76) | A valid session token, checked with Supabase Auth. The caller has a row in `admins`: the service checks this before it creates anything, and `create_specialist_row` checks it again. The new account is not a user or an admin. The email, a name of 1 to 100 characters and the role (`lawyer` or `psychologist`). | Creates a confirmed auth account with a random temporary password, marked `must_change_password` in its user metadata so that the specialist web asks for a new password at the first sign-in (the flag decides no access), and the `specialists` row linked to it by `user_id`, and writes `specialist_created` with the admin as the actor. If the row cannot be created, the auth account is deleted again. Returns the row without `user_id`, and the temporary password once; the service does not log or keep them. The only way to add a specialist: there is no self sign-up. |
| Delete own request | Postgres, `SECURITY DEFINER` | User, from the app | The caller is a user, and `requests.user_id = auth.uid()` | Deletes the request and all its messages. |
| Delete own account | Postgres, `SECURITY DEFINER` | User, from the app | The caller is a user with an anonymous auth account. Only the caller's own account is deleted. | Deletes the auth account and, with it, the `users` row and all the user's requests and messages. |

Server-side logic that clients do not call:

- **Assignment.** When a request is created, the server assigns it to the
  active specialist of the matching role with the fewest open requests. If
  there is none, the request waits without a specialist and goes to the next
  one who is added or activated. When a specialist is deactivated, their open
  requests go to another one. When a specialist's row is deleted, which only
  service_role or SQL can do, their open requests wait without a specialist in
  the same way.
- **Audit.** The two delete functions write `audit_events`, without request or
  message text. A trigger on `specialists` writes every creation and change
  of a specialist with the admin who made it (S5), and every deletion, which
  no client can do, without an actor.
- **Prompts.** The AI lawyer service reads both prompts from `settings` with
  service_role, at most once in 5 minutes. If the database does not answer,
  it uses the prompts it read last or its built-in copies. Neither the prompts
  nor their versions are logged.
- **Retention.** Every night a pg_cron schedule deletes closed requests with
  all their messages 30 days after they were closed (FR12, AAP-47), recovery
  attempts older than a day, and anonymous auth accounts that did not register
  within 7 days.

## 5. Test matrix for AAP-60

Fixtures:

- Request A: owned by user A, assigned to specialist A.
- Request B: owned by user B, assigned to specialist B.
- Users A and B have registered through the registration function.

"deny" means that nothing is read or changed. Depending on the table, the server
returns an error (the role has no privilege for the operation or the column, or
INSERT breaks a policy) or no error and 0 rows (RLS hides the row), so check
both. A server function returns an error, and Realtime delivers no event. Row 6
uses the transition to in_progress. Closing is final, so for row 32 use a new
request for each role, and for row 35 one of the closed ones. For row 19 change
`display_name`: changing `is_active` hands request A to another specialist.
Rows 9 and 30 remove data, so run them last, in that order. For row 30, deny
means that user A's account and data remain.
Row 18 uses `POST /admin/specialists` of the AI lawyer service.
`supabase/tests/database/admin_data.test.sql` checks the database side of rows
17 to 21, 23, 28 and 36, and `admins_read_own.test.sql` rows 29 and 37, on a
local database (`supabase test db`); AAP-60 still runs the matrix against the
project.

| # | Operation | User A | User B | Specialist A | Specialist B | Admin |
|---|---|---|---|---|---|---|
| 1 | Read user A's row in `users` | allow | deny | deny | deny | deny |
| 2 | Change `recovery_hash` in user A's row directly | deny | deny | deny | deny | deny |
| 3 | Create a request with `user_id` = own ID | allow | allow | deny | deny | deny |
| 4 | Create a request with `user_id` = user A | allow | deny | deny | deny | deny |
| 5 | Read request A | allow | deny | allow | deny | deny |
| 6 | Change the status of request A to in_progress | deny | deny | allow | deny | deny |
| 7 | Change any other column of request A, including `specialist_id` | deny | deny | deny | deny | deny |
| 8 | Delete request A directly (DELETE on `requests`) | deny | deny | deny | deny | deny |
| 9 | Delete request A through the delete-request function | allow | deny | deny | deny | deny |
| 10 | Read the messages of request A | allow | deny | allow | deny | deny |
| 11 | Send a message in request A with `author_id` = own ID | allow | deny | allow | deny | deny |
| 12 | Send a message in request A with someone else's `author_id` | deny | deny | deny | deny | deny |
| 13 | Change or delete a message in request A | deny | deny | deny | deny | deny |
| 14 | Receive Realtime events for new messages in request A | allow | deny | allow | deny | deny |
| 15 | Make a message appear in the chat of request A by sending an event on a Realtime channel | deny | deny | deny | deny | deny |
| 16 | Read specialist A's row in `specialists` | deny | deny | allow | deny | allow |
| 17 | Insert a row into `specialists` directly | deny | deny | deny | deny | deny |
| 18 | Create a specialist account through the function | deny | deny | deny | deny | allow |
| 19 | Change `role`, `display_name` or `is_active` in specialist A's row | deny | deny | deny | deny | allow |
| 20 | Change `user_id` in specialist A's row | deny | deny | deny | deny | deny |
| 21 | Delete specialist A's row | deny | deny | deny | deny | deny |
| 22 | Claim a role in own auth metadata (for example admin or specialist) and use a right that only that role has | deny | deny | deny | deny | deny |
| 23 | Read `audit_events` | deny | deny | deny | deny | allow |
| 24 | Insert, change or delete rows in `audit_events` | deny | deny | deny | deny | deny |
| 25 | Read published rows in `safe_points`, `guides` and `resources` | allow | allow | allow | allow | allow |
| 26 | Insert, change or delete rows in `safe_points`, `guides` or `resources` | deny | deny | deny | deny | allow |
| 27 | Read or write `law_chunks` | deny | deny | deny | deny | deny |
| 28 | Read or change `settings`, read `settings_history` | deny | deny | deny | deny | allow |
| 29 | Insert, change or delete rows in `admins` | deny | deny | deny | deny | deny |
| 30 | Delete user A's account through the delete-account function | allow | deny | deny | deny | deny |
| 31 | Call the registration function (users A and B are already registered) | deny | deny | deny | deny | deny |
| 32 | Close a request owned by user A and assigned to specialist A | allow | deny | allow | deny | deny |
| 33 | Read unpublished rows in `safe_points`, `guides` and `resources` | deny | deny | deny | deny | allow |
| 34 | Read `recovery_hash` in user A's row | deny | deny | deny | deny | deny |
| 35 | Send a message in a closed request of user A | deny | deny | deny | deny | deny |
| 36 | Insert, change or delete rows in `settings_history` | deny | deny | deny | deny | deny |
| 37 | Read rows in `admins` | deny | deny | deny | deny | own row only |

Also check:

- Without a session (publishable key only), every operation on every table is
  denied.
- When user A creates a request with a chosen `specialist_id` or `status`, the
  insert is rejected or the stored values are the ones the server set.
- After rows 18 and 19, the creation and the change of the specialist appear in
  `audit_events` with the admin's ID in `actor_id` (S5).
- The admin cannot add or delete rows in `settings` or set `version` by hand.
- After row 28, the replaced text is in `settings_history` with its version
  and the admin, and `audit_events` has `setting_changed` with the key and the
  new version but no text.
- A deactivated specialist reads no requests and messages.
- User B subscribes to every event on `requests` and `messages` while user A
  deletes a request, and receives no event about it (Section 3,
  `mobile/scripts/check-deletion.mjs`).

## 6. Traceability

Threats from `docs/security/threat-model.md` that this matrix addresses:

| Threat | How the matrix addresses it | Test rows |
|---|---|---|
| **S1.** A specialist reads conversations not assigned to them | Specialists read and write only in assigned requests. Realtime follows the same rule. | 5, 6, 10, 11, 14, 32 |
| **S2.** Someone gives themselves the specialist role or an assignment | Roles come only from server tables, never from metadata. Only service_role writes `admins`. Specialists are created only by the server function, and `user_id` cannot be changed. The server sets the assignment. | 7, 17, 18, 20, 22, 29 |
| **S3.** A specialist tries to identify a user | Specialists have no access to `users`, so they never see `public_id`. They see only assigned requests and their messages. | 1, 34 |
| **S5.** The admin creates a specialist account and reads new requests through it | Admin has no access to requests and messages. Specialists are created only through the create-specialist function, and every creation and change is written to `audit_events` with the admin's ID. | 5, 10, 18, 19 and the `audit_events` check |
| **X3.** Reading or changing other users' data with the publishable key | Deny by default, own-row conditions, the author check on messages, no client events on Realtime channels, and no access for anon. | 1–15, 30–32, 34, check without a session |

Tasks that implement and check the matrix:

| Task | Part of the matrix |
|---|---|
| AAP-40 | RLS policies and column limits for every table, including `admins` (Section 2) |
| AAP-41 | Anonymous sign-in, the `users` table, and the registration and recovery functions |
| AAP-42 | Tables and policies for `safe_points`, `guides` and `resources` |
| AAP-43 | Requests, messages, automatic assignment and Realtime (Sections 2 to 4) |
| AAP-45 | `law_chunks` and its search function |
| AAP-47 | The delete-request and delete-account functions, and retention |
| AAP-48 | The `settings` table and its history, the create-specialist function, and audit entries for creating and changing specialists (S5) and for changing settings |
| AAP-80 | No DELETE events in Realtime (Section 3) |
| AAP-82 | The admin cannot delete rows of `specialists` (Section 2) |
| AAP-60 | Checks the matrix with the test matrix (Section 5) |
