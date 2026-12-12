-- AAP-40: RLS policies from docs/security/roles.md.
-- Covers the tables that exist now: users, specialists, requests, messages,
-- audit_events, plus the new admins table. Policies for safe_points, guides,
-- resources, settings and law_chunks come with the migrations that create
-- them (AAP-42, AAP-45, AAP-48). Realtime channel policies come with AAP-43.

-- 1. Admin list. Only service_role writes it; no client role reads it.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- 2. Role helpers (roles.md, rule 7). They live in a schema that the API
-- does not expose, run with the owner's rights and read only server tables.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

create function private.current_specialist_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.specialists where user_id = (select auth.uid()) and is_active $$;

create function private.is_app_user() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.users where id = (select auth.uid())) $$;

revoke all on function private.is_admin(), private.current_specialist_id(),
  private.is_app_user() from public, anon;
grant execute on function private.is_admin(), private.current_specialist_id(),
  private.is_app_user() to authenticated;

-- 3. anon has no access to any table (rule 4).
revoke all on public.users, public.specialists, public.admins, public.requests,
  public.messages, public.audit_events from anon;

-- 4. users: a user reads only their own row. Writes go through the
-- registration, recovery and delete-account functions (AAP-41, AAP-47).
create policy users_select_own on public.users
  for select to authenticated
  using (id = (select auth.uid()));

-- 5. specialists: a specialist reads their own row; the admin reads, updates
-- and deletes all rows. New specialists come only from the create-specialist
-- function (AAP-48). The admin cannot change user_id (column privileges).
create policy specialists_select on public.specialists
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy specialists_update_admin on public.specialists
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy specialists_delete_admin on public.specialists
  for delete to authenticated
  using ((select private.is_admin()));
revoke insert, update on public.specialists from authenticated;
grant update (role, display_name, is_active) on public.specialists to authenticated;

-- 6. requests: users see and create their own; specialists see assigned ones
-- and change only status. The admin has no access (minimisation).
create policy requests_select on public.requests
  for select to authenticated
  using (user_id = (select auth.uid())
         or specialist_id = (select private.current_specialist_id()));
create policy requests_insert_user on public.requests
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_app_user()));
create policy requests_update_specialist on public.requests
  for update to authenticated
  using (specialist_id = (select private.current_specialist_id()))
  with check (specialist_id = (select private.current_specialist_id()));
revoke update on public.requests from authenticated;
grant update (status) on public.requests to authenticated;

-- The server, not the client, sets status, assignment and closing time.
-- Automatic assignment by category is added in AAP-43.
create function private.requests_set_server_fields() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.status := 'new';
  new.specialist_id := null;
  new.closed_at := null;
  return new;
end $$;
create trigger requests_set_server_fields
  before insert on public.requests
  for each row execute function private.requests_set_server_fields();

-- 7. messages: read and write only in own or assigned requests, under your
-- own author_id and matching role. Never updated or deleted one by one.
create policy messages_select on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.requests r
    where r.id = request_id
      and (r.user_id = (select auth.uid())
           or r.specialist_id = (select private.current_specialist_id()))));
create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.requests r
      where r.id = request_id
        and ((author_role = 'user' and r.user_id = (select auth.uid()))
          or (author_role = 'specialist'
              and r.specialist_id = (select private.current_specialist_id())))));
revoke update, delete on public.messages from authenticated;

-- 8. audit_events: only the admin reads; only triggers and functions write.
create policy audit_events_select_admin on public.audit_events
  for select to authenticated
  using ((select private.is_admin()));
revoke insert, update, delete on public.audit_events from authenticated;

-- 9. Supabase's own event-trigger function must not be callable through the
-- API (Security Advisor warning). Only the hosted project has this function;
-- a local database started by the Supabase CLI does not.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
