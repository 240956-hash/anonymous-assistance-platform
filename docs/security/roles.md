# Roles and access matrix

This document defines who may read and change each table in the Supabase
database. AAP-40 writes the RLS policies from it, and AAP-60 checks them with
the test matrix in Section 5. Threat IDs such as S1 and X3 refer to
`docs/security/threat-model.md`.

Status: design target. None of this is implemented yet.

## 1. Roles

| Role | Who | Postgres role | How the role is determined |
|---|---|---|---|
| anon | Anyone without a session, holding only the publishable key | `anon` | No session |
| user | A person using the mobile app, signed in anonymously through Supabase | `authenticated` | A row in `users` with `id = auth.uid()` |
| specialist | A psychologist or lawyer who works on the requests assigned to them | `authenticated` | A row in `specialists` with `user_id = auth.uid()` |
| admin | Manages specialists, help points, guides, resources and settings | `authenticated` | A row in `admins` with `user_id = auth.uid()` |
| service_role | Server only: the AI lawyer service and Supabase Edge Functions | `service_role` | The secret key. Bypasses RLS. |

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
   before it reads or writes data.
5. **Privileged code checks the caller itself.** service_role (the AI lawyer
   service and Edge Functions) and Postgres functions with `SECURITY DEFINER`
   act with more rights than the caller, so they check the caller themselves.
   The secret key is kept only in the AI lawyer service environment, the Edge
   Functions secrets and GitHub Secrets. It never reaches the app or the
   specialist web (X4).
6. **Column limits need more than RLS.** RLS filters rows, not columns. Where a
   cell limits columns (`requests.status`, `specialists.user_id`), enforce the
   limit with column privileges or a trigger.
7. **Role lookups inside policies.** Specialists can read their own row in
   `specialists`, so policies can look it up directly. No client role reads
   `admins`, so policies check it through a `SECURITY DEFINER` helper with a
   fixed `search_path`. Without this, RLS hides the row and the check always
   fails.

### Notation

- **current specialist**: the `id` of the `specialists` row with
  `user_id = auth.uid()`.
- **own request**: a request with `requests.user_id = auth.uid()`.
- **assigned request**: a request with `requests.specialist_id` = current
  specialist.
- **in own requests**, **in assigned requests**: a message whose `request_id`
  points to an own or an assigned request.
- Column names (`id`, `public_id`, `user_id`, `specialist_id`, `request_id`,
  `author_id`, `status`, `recovery_hash`) are the ones this matrix assumes. If
  the schema uses other names, the conditions stay the same.

## 2. Table access

Each cell lists the operations a role may perform and the rows they apply to.
"—" means no access. "All" means every operation on every row.

| Table | anon | user | specialist | admin | service_role |
|---|---|---|---|---|---|
| `users` | — | SELECT: own row (`id = auth.uid()`)<br>INSERT, UPDATE, DELETE: — (only through the functions in Section 4) | — | — | All |
| `specialists` | — | — | SELECT: own row (`user_id = auth.uid()`)<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>UPDATE: all rows, every column except `user_id`<br>DELETE: all rows<br>INSERT: — (only through the create-specialist function) | All |
| `admins` | — | — | — | — | All |
| `requests` | — | SELECT: own requests<br>INSERT: own requests (`user_id = auth.uid()`), and the caller is a user<br>UPDATE: —<br>DELETE: own requests, only through the delete-request and delete-account functions | SELECT: assigned requests<br>UPDATE: assigned requests, `status` column only<br>INSERT, DELETE: — | — | All |
| `messages` | — | SELECT: in own requests<br>INSERT: in own requests, with `author_id = auth.uid()`<br>UPDATE, DELETE: — | SELECT: in assigned requests<br>INSERT: in assigned requests, with `author_id = auth.uid()`<br>UPDATE, DELETE: — | — | All |
| `audit_events` | — | — | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | All |
| `safe_points` | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `guides` | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `resources` | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `law_chunks` | — | — | — | — | All (AI lawyer service) |
| `settings` | — | — | — | SELECT, INSERT, UPDATE, DELETE: all rows | All |

### Notes by table

- **`users`.** The registration function creates the row with `public_id` and
  the first `recovery_hash`. After that, only the recovery function changes the
  hash, and only the delete-account function deletes the row (Section 4).
  `public_id` is the ID used for recovery: a random value that is not equal to
  `auth.uid()`. Specialists have no access to `users`, so they never see
  `public_id`. They see only the internal `requests.user_id` and cannot lock a
  user out of recovery (X1).
- **`specialists`.** New specialists are added only through the
  create-specialist function. Admin cannot change `user_id`, the link to the
  auth account. Otherwise an admin could point a specialist row at their own
  account and read that specialist's requests.
- **`admins`.** One row per admin, keyed by `user_id`. Only service_role
  writes it, and no client role reads it (rule 7).
- **`requests`.** When a request is created, the server sets `specialist_id`
  from its category (automatic assignment) and sets the initial `status`.
  Values the client sends for these two columns never take effect. Users
  cannot change the status. Allowed status values and transitions are defined
  in AAP-43.
- **`requests` and `messages` for admin.** Admin has no access to requests or
  messages. Assignment is automatic, so admin does not need request texts.
  This is a deliberate minimisation of access. Residual: an admin can create a
  specialist account, sign in with it and receive new requests of its
  category (threat S5). Creating and changing specialists is written to
  `audit_events`; beyond that, only organisational rules cover this.
- **`messages`.** `author_id = auth.uid()` stops a client from writing in
  someone else's name. Messages are never edited or deleted one by one. They
  are deleted together with their request or with the user's account
  (Section 4).
- **`audit_events`.** Only triggers and server functions write this table.
  Entries contain no request or message text.
- **`law_chunks`.** Only the AI lawyer service reads and writes this table,
  with service_role.

## 3. Realtime

- Events about new rows in `messages` for request R reach only two people:
  the user who owns R and the specialist assigned to R.
- Nobody else receives them: not anon, not other users or specialists, and
  not admin.
- The rule matches SELECT on `messages`: a client receives an event only for a
  row it may read. The private channels from X3 apply the same condition when
  a client joins.
- Clients do not send events on these channels. A new message is written with
  INSERT on `messages`, which checks the policies in Section 2, and the event
  comes from that change. Otherwise a client could put a message with a false
  author into the channel.

## 4. Server functions

Each function runs either as a Postgres function with `SECURITY DEFINER` and
a fixed `search_path`, which needs no secret key, or as a Supabase Edge
Function with service_role, whose secret key is kept in the Edge Functions
secrets. Both act with more rights than the caller, so each function checks
the caller itself. A caller that fails the checks gets an error.

| Function | Runs as | Called by | Checks | Effect |
|---|---|---|---|---|
| Register user | Postgres, `SECURITY DEFINER` | The app, once, right after anonymous sign-in | The caller signed in anonymously and has no `users` row yet. A repeated call is rejected. | Creates the `users` row with a random `public_id` and a bcrypt hash of the phrase. |
| Recover access | Postgres, `SECURITY DEFINER` | The app on a new device, from its anonymous session | `public_id` and the phrase against `recovery_hash` (bcrypt). At most 5 attempts per `public_id` per 15 minutes. The same error for an unknown ID and a wrong phrase (X1). | Gives the caller access to the account with that `public_id`; AAP-41 defines how. After registration, the only way `recovery_hash` changes. |
| Create specialist account | Edge Function, service_role | Admin, from the web workspace | The caller has a row in `admins` | Creates the auth account and the `specialists` row linked to it by `user_id`. The only way to add a specialist: there is no self sign-up. |
| Delete own request | Postgres, `SECURITY DEFINER` | User, from the app | `requests.user_id = auth.uid()` | Deletes the request and all its messages. |
| Delete own account | Edge Function, service_role | User, from the app | The caller is a user. Only the caller's own account is deleted. | Deletes all the user's requests and messages, the `users` row and the auth account. |

Server-side logic that clients do not call:

- **Assignment.** When a request is created, the server sets `specialist_id`
  from the request category.
- **Audit.** Triggers and server functions write `audit_events`, without
  request or message text. Every creation and change of a specialist is
  recorded (S5).
- **Retention.** A pg_cron schedule deletes closed requests with all their
  messages 30 days after they were closed (FR12, AAP-47).

## 5. Test matrix for AAP-60

Fixtures:

- Request A: owned by user A, assigned to specialist A.
- Request B: owned by user B, assigned to specialist B.
- Users A and B have registered through the registration function.

"deny" means: SELECT returns no rows, INSERT fails with an RLS error, UPDATE
and DELETE affect 0 rows (there is no error, so check the row count), a server
function returns an error, and Realtime delivers no event. Row 6 uses a status
transition that AAP-43 allows. Rows 9, 21 and 30 remove data, so run them last,
in that order. For row 30, deny means that user A's account and data remain.

| # | Operation | User A | User B | Specialist A | Specialist B | Admin |
|---|---|---|---|---|---|---|
| 1 | Read user A's row in `users` | allow | deny | deny | deny | deny |
| 2 | Change `recovery_hash` in user A's row directly | deny | deny | deny | deny | deny |
| 3 | Create a request with `user_id` = own ID | allow | allow | deny | deny | deny |
| 4 | Create a request with `user_id` = user A | allow | deny | deny | deny | deny |
| 5 | Read request A | allow | deny | allow | deny | deny |
| 6 | Change the status of request A | deny | deny | allow | deny | deny |
| 7 | Change any other column of request A, including `specialist_id` | deny | deny | deny | deny | deny |
| 8 | Delete request A directly (DELETE on `requests`) | deny | deny | deny | deny | deny |
| 9 | Delete request A through the delete-request function | allow | deny | deny | deny | deny |
| 10 | Read the messages of request A | allow | deny | allow | deny | deny |
| 11 | Send a message in request A with `author_id` = own ID | allow | deny | allow | deny | deny |
| 12 | Send a message in request A with someone else's `author_id` | deny | deny | deny | deny | deny |
| 13 | Change or delete a message in request A | deny | deny | deny | deny | deny |
| 14 | Receive Realtime events for new messages in request A | allow | deny | allow | deny | deny |
| 15 | Send an event on the Realtime channel of request A | deny | deny | deny | deny | deny |
| 16 | Read specialist A's row in `specialists` | deny | deny | allow | deny | allow |
| 17 | Insert a row into `specialists` directly | deny | deny | deny | deny | deny |
| 18 | Create a specialist account through the function | deny | deny | deny | deny | allow |
| 19 | Change specialist A's row, except `user_id` | deny | deny | deny | deny | allow |
| 20 | Change `user_id` in specialist A's row | deny | deny | deny | deny | deny |
| 21 | Delete specialist A's row | deny | deny | deny | deny | allow |
| 22 | Claim a role in own auth metadata (for example admin or specialist) and use a right that only that role has | deny | deny | deny | deny | deny |
| 23 | Read `audit_events` | deny | deny | deny | deny | allow |
| 24 | Insert, change or delete rows in `audit_events` | deny | deny | deny | deny | deny |
| 25 | Read `safe_points`, `guides` and `resources` | allow | allow | allow | allow | allow |
| 26 | Insert, change or delete rows in `safe_points`, `guides` or `resources` | deny | deny | deny | deny | allow |
| 27 | Read or write `law_chunks` | deny | deny | deny | deny | deny |
| 28 | Read or change `settings` | deny | deny | deny | deny | allow |
| 29 | Insert, change or delete rows in `admins` | deny | deny | deny | deny | deny |
| 30 | Delete user A's account through the delete-account function | allow | deny | deny | deny | deny |
| 31 | Call the registration function (users A and B are already registered) | deny | deny | deny | deny | deny |

Also check:

- Without a session (publishable key only), every operation on every table is
  denied.
- When user A creates a request with a chosen `specialist_id` or `status`, the
  insert is rejected or the stored values are the ones the server set.
- After rows 18 and 19, the creation and the change of the specialist appear in
  `audit_events` (S5).

## 6. Traceability

Threats from `docs/security/threat-model.md` that this matrix addresses:

| Threat | How the matrix addresses it | Test rows |
|---|---|---|
| **S1.** A specialist reads conversations not assigned to them | Specialists read and write only in assigned requests. Realtime follows the same rule. | 5, 6, 10, 11, 14 |
| **S2.** Someone gives themselves the specialist role or an assignment | Roles come only from server tables, never from metadata. Only service_role writes `admins`. Specialists are created only by the server function, and `user_id` cannot be changed. The server sets the assignment. | 7, 17, 18, 20, 22, 29 |
| **S3.** A specialist tries to identify a user | Specialists have no access to `users`, so they never see `public_id`. They see only assigned requests and their messages. | 1 |
| **S5.** The admin creates a specialist account and reads new requests through it | Admin has no access to requests and messages. Specialists are created only through the create-specialist function, and every creation and change is written to `audit_events`. | 5, 10, 18, 19 and the `audit_events` check |
| **X3.** Reading or changing other users' data with the publishable key | Deny by default, own-row conditions, the author check on messages, no client events on Realtime channels, and no access for anon. | 1–15, 30, 31, check without a session |

Tasks that implement and check the matrix:

| Task | Part of the matrix |
|---|---|
| AAP-40 | RLS policies and column limits for every table, including `admins` (Section 2) |
| AAP-41 | Anonymous sign-in, the `users` table, and the registration and recovery functions |
| AAP-43 | Requests, messages, automatic assignment and Realtime (Sections 2 to 4) |
| AAP-47 | The delete-request and delete-account functions |
| AAP-48 | Admin access to `specialists`, `safe_points`, `guides`, `resources` and `settings`, the create-specialist function, and audit entries for creating and changing specialists (S5) |
| AAP-60 | Checks the matrix with the test matrix (Section 5) |
