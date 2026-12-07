-- AAP-40: table privileges for the API roles.
-- This project does not grant table privileges to anon, authenticated and
-- service_role automatically, so every table needs explicit grants. Grants say
-- which operations a role may try at all; RLS policies then decide which rows.
-- New tables in later migrations must add their own grants in the same way.

-- 1. Remove privileges that the API never needs.
revoke truncate, references, trigger on public.users, public.specialists,
  public.admins, public.requests, public.messages, public.audit_events
  from anon, authenticated;

-- 2. authenticated: only what the policies in rls_policies allow.
grant select on public.users to authenticated;
grant select, delete on public.specialists to authenticated;
grant select, insert on public.requests to authenticated;
grant select, insert on public.messages to authenticated;
grant select on public.audit_events to authenticated;
-- Column grants from rls_policies stay: specialists (role, display_name,
-- is_active) and requests (status) for update. admins gets nothing.

-- 3. service_role: server functions (AAP-41, AAP-47, AAP-48) work with all
-- tables. It bypasses RLS and is never shipped in the app.
grant select, insert, update, delete on public.users, public.specialists,
  public.admins, public.requests, public.messages, public.audit_events
  to service_role;
