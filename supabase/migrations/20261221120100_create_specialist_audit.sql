-- AAP-48: creating specialists and the audit of specialist changes
-- (docs/security/roles.md, Section 4 and rows 18 and 19; threats S2 and S5).
-- The admin creates a specialist through POST /admin/specialists of the AI
-- lawyer service. The service checks that the caller is an admin, creates the
-- auth account with the secret key and then calls create_specialist_row,
-- which only service_role may call. Every creation, change and deletion of a
-- specialists row is written to audit_events with the admin who made it.

-- 1. Who made the change. Null for the users' own deletions (AAP-47), which
-- must not link a user to a request, and for changes made with SQL.
alter table public.audit_events add column actor_id uuid;

-- The actor is the signed-in caller. Calls with the secret key have no
-- auth.uid(); create_specialist_row then names the admin in app.actor_id,
-- which only lives until the end of its transaction.
create function private.audit_actor() returns uuid
language sql stable set search_path = ''
as $$
  select coalesce((select auth.uid()),
                  nullif(current_setting('app.actor_id', true), '')::uuid)
$$;

create function private.specialists_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new is not distinct from old then
    return null;
  end if;
  insert into public.audit_events (operation, object_id, actor_id)
  values (case tg_op when 'INSERT' then 'specialist_created'
                     when 'UPDATE' then 'specialist_updated'
                     else 'specialist_deleted' end,
          case tg_op when 'DELETE' then old.id else new.id end,
          private.audit_actor());
  return null;
end $$;
create trigger specialists_audit after insert or update or delete on public.specialists
  for each row execute function private.specialists_audit();

-- 2. The specialists row for an auth account that the service has just
-- created. admin_id is the caller checked by the service; it is checked here
-- again. An account that is already a user or an admin cannot become a
-- specialist (roles.md, rule 3).
create function public.create_specialist_row(admin_id uuid, user_id uuid,
                                              role public.specialist_role, display_name text)
returns public.specialists
language plpgsql volatile set search_path = ''
as $$
declare
  clean_name text := btrim(regexp_replace(coalesce(display_name, ''), '\s+', ' ', 'g'));
  created public.specialists;
begin
  if admin_id is null or not exists (
      select 1 from public.admins a where a.user_id = create_specialist_row.admin_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.users u where u.id = create_specialist_row.user_id)
     or exists (select 1 from public.admins a where a.user_id = create_specialist_row.user_id) then
    raise exception 'account already has a role' using errcode = '22023';
  end if;
  if char_length(clean_name) not between 1 and 100 then
    raise exception 'display_name must be 1 to 100 characters' using errcode = '22023';
  end if;

  perform set_config('app.actor_id', admin_id::text, true);
  insert into public.specialists (user_id, role, display_name)
  values (create_specialist_row.user_id, create_specialist_row.role, clean_name)
  returning * into created;
  perform set_config('app.actor_id', '', true);
  return created;
end $$;

-- 3. Only service_role calls the function; the helpers are internal.
revoke all on function public.create_specialist_row(uuid, uuid, public.specialist_role, text)
  from public, anon, authenticated;
grant execute on function public.create_specialist_row(uuid, uuid, public.specialist_role, text)
  to service_role;
revoke all on function private.audit_actor(), private.specialists_audit()
  from public, anon, authenticated;
