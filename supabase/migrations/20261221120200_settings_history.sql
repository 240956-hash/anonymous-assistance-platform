-- AAP-48: history of the settings (the prompts of the AI lawyer).
-- When the value of a setting changes, the text it replaces is kept in
-- settings_history with its version, and audit_events records who changed
-- which setting and the new version. The audit entry holds no text.

-- 1. Details of an audit entry that are not an object ID, for now the key and
-- the new version of a setting. Never a text written by a user or an admin.
alter table public.audit_events add column details jsonb
  check (details is null or jsonb_typeof(details) = 'object');

-- 2. One row per replaced text: the key, the version that text had, the text,
-- when it was replaced and by whom (null for a change made with SQL or with
-- the secret key).
create table public.settings_history (
  key text not null,
  version integer not null,
  value text not null,
  changed_at timestamptz not null default now(),
  actor_id uuid,
  primary key (key, version)
);

create function private.settings_after_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := private.audit_actor();
begin
  insert into public.settings_history (key, version, value, changed_at, actor_id)
  values (old.key, old.version, old.value, now(), actor);
  insert into public.audit_events (operation, object_id, actor_id, details)
  values ('setting_changed', null, actor,
          jsonb_build_object('key', new.key, 'version', new.version));
  return null;
end $$;
create trigger settings_after_update after update of value on public.settings
  for each row when (old.value is distinct from new.value)
  execute function private.settings_after_update();
revoke all on function private.settings_after_update() from public, anon, authenticated;

-- 3. RLS: only the admin reads the history. Only the trigger writes it.
alter table public.settings_history enable row level security;
create policy settings_history_select_admin on public.settings_history for select to authenticated
  using ((select private.is_admin()));

revoke all on public.settings_history from anon, authenticated;
grant select on public.settings_history to authenticated;
grant select, insert, update, delete on public.settings_history to service_role;
