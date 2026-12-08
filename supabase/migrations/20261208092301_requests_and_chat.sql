-- AAP-43: requests and chat with a specialist (FR4, FR5, FR6, NFR3, NFR4).
-- Status flow, assignment by category, no duplicate messages, Realtime.
-- Texts never appear in errors or audit_events (threat model I-series).

-- 1. Text length is checked by a trigger before the CHECK constraints run.
-- A failed CHECK puts the whole row, with the text, into the error detail
-- and the Postgres log; this error has no row data.
create function private.check_text() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.text is null or char_length(new.text) not between 1 and 5000 then
    raise exception 'text must be 1 to 5000 characters' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger requests_check_text before insert on public.requests
  for each row execute function private.check_text();
create trigger messages_check_text before insert on public.messages
  for each row execute function private.check_text();

-- 2. Assignment by category: the active specialist of the matching role
-- with the fewest open requests. Null when nobody is available yet.
create function private.pick_specialist(cat public.request_category) returns uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from public.specialists s
  where s.is_active
    and s.role = case cat when 'legal' then 'lawyer'::public.specialist_role
                          else 'psychologist'::public.specialist_role end
  order by (select count(*) from public.requests r
            where r.specialist_id = s.id and r.status <> 'closed'), s.created_at
  limit 1
$$;

-- The server sets status, assignment and closing time on insert
-- (replaces the AAP-40 version, which only cleared them).
create or replace function private.requests_set_server_fields() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.status := 'new';
  new.closed_at := null;
  new.specialist_id := private.pick_specialist(new.category);
  return new;
end $$;

-- A specialist who becomes active takes waiting requests of their category.
-- A specialist who is deactivated hands open requests to another one.
create function private.specialists_reassign() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    update public.requests r set specialist_id = new.id
    where r.specialist_id is null and r.status <> 'closed'
      and r.category = case new.role when 'lawyer' then 'legal'::public.request_category
                                     else 'psych'::public.request_category end;
  elsif tg_op = 'UPDATE' and old.is_active and not new.is_active then
    update public.requests r set specialist_id = private.pick_specialist(r.category)
    where r.specialist_id = new.id and r.status <> 'closed';
  end if;
  return null;
end $$;
create trigger specialists_reassign after insert or update of is_active on public.specialists
  for each row execute function private.specialists_reassign();

-- 3. Status flow: new -> in_progress -> answered <-> in_progress, and any
-- open status -> closed. Closed is final. Other transitions are rejected.
create function private.requests_check_transition() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if not ((old.status, new.status) in (
        ('new', 'in_progress'), ('new', 'answered'), ('new', 'closed'),
        ('in_progress', 'answered'), ('in_progress', 'closed'),
        ('answered', 'in_progress'), ('answered', 'closed'))) then
      raise exception 'status transition % -> % is not allowed', old.status, new.status
        using errcode = '22023';
    end if;
    if new.status = 'closed' then
      new.closed_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger requests_check_transition before update on public.requests
  for each row execute function private.requests_check_transition();

-- 4. A user may close their own request (the only change a user can make).
create policy requests_close_user on public.requests
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and status = 'closed');

-- 5. Messages: a client-made ID makes resending safe. The same author and
-- client_id twice is one message; the client inserts with ON CONFLICT DO NOTHING.
alter table public.messages add column client_id uuid not null default gen_random_uuid();
alter table public.messages add constraint messages_author_client_key unique (author_id, client_id);

-- No messages in closed requests. A specialist reply marks the request
-- answered; a user message after an answer puts it back in progress.
create function private.messages_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select status from public.requests where id = new.request_id) = 'closed' then
    raise exception 'request is closed' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger messages_before_insert before insert on public.messages
  for each row execute function private.messages_before_insert();

create function private.messages_update_status() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.author_role = 'specialist' then
    update public.requests set status = 'answered'
    where id = new.request_id and status in ('new', 'in_progress');
  else
    update public.requests set status = 'in_progress'
    where id = new.request_id and status = 'answered';
  end if;
  return null;
end $$;
create trigger messages_update_status after insert on public.messages
  for each row execute function private.messages_update_status();

revoke all on function private.check_text(), private.pick_specialist(public.request_category),
  private.requests_set_server_fields(), private.specialists_reassign(),
  private.requests_check_transition(), private.messages_before_insert(),
  private.messages_update_status() from public, anon, authenticated;

-- 6. Realtime: Postgres changes for requests and messages. Realtime checks
-- the same SELECT policies for every subscriber, so a user receives only
-- their own rows and a specialist only assigned ones.
alter publication supabase_realtime add table public.requests, public.messages;
