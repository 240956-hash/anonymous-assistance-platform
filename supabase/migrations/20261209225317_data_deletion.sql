-- AAP-47: deletion by the user and by retention (FR12; threat model I6;
-- docs/security/roles.md, server functions and rows 9 and 30).
-- The app never deletes rows directly: it calls these two functions.
-- Messages go with their request (on delete cascade), requests and the users
-- row go with the auth account.

-- 1. Delete own request: the request and all its messages.
create function public.delete_request(request_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.users where id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.requests r
  where r.id = delete_request.request_id and r.user_id = (select auth.uid());
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  insert into public.audit_events (operation, object_id) values ('request_deleted', request_id);
end $$;

-- 2. Delete own account: the auth account, and with it the users row, all
-- requests and all messages. Only an anonymous app user can do this; a
-- specialist or admin account is never deleted this way. roles.md planned an
-- Edge Function; a Postgres function does the same without the secret key.
create function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not exists (select 1 from public.users where id = uid) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from auth.users where id = uid and is_anonymous;
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.audit_events (operation, object_id) values ('account_deleted', null);
end $$;

revoke all on function public.delete_request(uuid), public.delete_my_account() from public, anon;
grant execute on function public.delete_request(uuid), public.delete_my_account() to authenticated;

-- 3. Retention, run every night by pg_cron:
--   closed requests with their messages, 30 days after closing (FR12);
--   recovery attempts older than a day;
--   anonymous sign-ins that never registered, after 7 days (the app signs in
--   on first run; without a users row such an account holds no data).
create function private.run_retention() returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  delete from public.requests
  where status = 'closed' and closed_at < now() - interval '30 days';
  delete from private.recovery_attempts where attempted_at < now() - interval '1 day';
  delete from auth.users u
  where u.is_anonymous and u.created_at < now() - interval '7 days'
    and not exists (select 1 from public.users p where p.id = u.id);
end $$;
revoke all on function private.run_retention() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('aap-retention', '20 3 * * *', 'select private.run_retention()');
