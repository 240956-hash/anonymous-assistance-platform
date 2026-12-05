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
