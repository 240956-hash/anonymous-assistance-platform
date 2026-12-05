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
| admin | Manages specialists, help points, guides, resources and settings | `authenticated` | An entry for `auth.uid()` in a server-side admin list (Section 6) |
| service_role | Server only: the AI lawyer service and server functions | `service_role` | The secret key. Bypasses RLS. |

### Rules

1. **Deny by default.** RLS is enabled on every table. Any operation that
   Section 2 does not allow is denied.
2. **Roles come only from server tables.** The specialist and admin roles are
   read only from `specialists` and the admin list, which users cannot change.
   Policies never use `user_metadata` or any other value that a user can edit
   (S2).
3. **One role per account.** The matrix assumes that an account is a user, a
   specialist or an admin, never more than one.
4. **anon has no access to any table.** The app always signs in anonymously
   before it reads or writes data.
5. **service_role bypasses RLS.** Server code that uses it checks the caller
   itself. The secret key never reaches the app or the specialist web (X4).
6. **Column limits need more than RLS.** RLS filters rows, not columns. Where a
   cell limits columns (`requests.status`, `specialists.user_id`), enforce the
   limit with column privileges or a trigger.
7. **Role lookups inside policies.** A policy that checks `specialists` or the
   admin list must be able to see the caller's own row there, through a SELECT
   policy or a `SECURITY DEFINER` helper with a fixed `search_path`. Otherwise
   RLS hides the row and the check always fails.

### Notation

- **current specialist**: the `id` of the `specialists` row with
  `user_id = auth.uid()`.
- **own request**: a request with `requests.user_id = auth.uid()`.
- **assigned request**: a request with `requests.specialist_id` = current
  specialist.
- **in own requests**, **in assigned requests**: a message whose `request_id`
  points to an own or an assigned request.
- Column names (`id`, `user_id`, `specialist_id`, `request_id`, `author_id`,
  `status`, `recovery_hash`) are the ones this matrix assumes. If the schema
  uses other names, the conditions stay the same.

## 2. Table access

Each cell lists the operations a role may perform and the rows they apply to.
"—" means no access. "All" means every operation on every row.

| Table | anon | user | specialist | admin | service_role |
|---|---|---|---|---|---|
| `users` | — | SELECT: own row (`id = auth.uid()`)<br>INSERT, UPDATE, DELETE: — | — | — | All |
| `specialists` | — | — | SELECT: own row (`user_id = auth.uid()`)<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>UPDATE: all rows, every column except `user_id`<br>DELETE: all rows<br>INSERT: — (only through the create-specialist function) | All |
| `requests` | — | SELECT: own requests<br>INSERT: own requests (`user_id = auth.uid()`), and the caller is a user<br>UPDATE: —<br>DELETE: own requests, only through the delete function | SELECT: assigned requests<br>UPDATE: assigned requests, `status` column only<br>INSERT, DELETE: — | — | All |
| `messages` | — | SELECT: in own requests<br>INSERT: in own requests, with `author_id = auth.uid()`<br>UPDATE, DELETE: — | SELECT: in assigned requests<br>INSERT: in assigned requests, with `author_id = auth.uid()`<br>UPDATE, DELETE: — | — | All |
| `audit_events` | — | — | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | All |
| `safe_points` | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `guides` | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `resources` | — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT: all rows<br>INSERT, UPDATE, DELETE: — | SELECT, INSERT, UPDATE, DELETE: all rows | All |
| `law_chunks` | — | — | — | — | All (AI lawyer service) |
| `settings` | — | — | — | SELECT, INSERT, UPDATE, DELETE: all rows | All |

### Notes by table

- **`users`.** The client never writes `recovery_hash`; it changes only through
  the recovery function (Section 4). How the row and its first hash are created
  at first sign-in is an open point (Section 6).
- **`specialists`.** New specialists are added only through the
  create-specialist function. Admin cannot change `user_id`, the link to the
  auth account. Otherwise an admin could point a specialist row at their own
  account and read that specialist's requests.
- **`requests`.** When a request is created, the server sets `specialist_id`
  from its category (automatic assignment) and sets the initial `status`.
  Values the client sends for these two columns never take effect. Users
  cannot change the status. Allowed status values and transitions are defined
  in AAP-43.
- **`requests` and `messages` for admin.** Admin has no access to requests or
  messages. Assignment is automatic, so admin does not need request texts.
  This is a deliberate minimisation of access. Residual: an admin can create a
  specialist account, sign in with it and receive new requests of its
  category. Only organisational rules cover this.
- **`messages`.** `author_id = auth.uid()` stops a client from writing in
  someone else's name. Messages are never edited or deleted one by one. They
  are deleted together with their request (Section 4).
- **`audit_events`.** Only triggers and server functions write this table.
  Entries contain no request or message text.
- **`law_chunks`.** Only the AI lawyer service reads and writes this table,
  with service_role.
