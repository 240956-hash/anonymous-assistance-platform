-- AAP-41: registration and recovery for anonymous users
-- (docs/security/roles.md, server functions; threat model X1, P10, S3).
-- The app signs in anonymously, makes a six-word phrase on the device and
-- sends it once to register_user. The server keeps only a bcrypt hash. The
-- phrase never comes back in a response, and errors never include it.

-- 1. Recovery moves the account to the new device's auth user, so request
-- owners must follow a change of users.id.
alter table public.requests drop constraint requests_user_id_fkey;
alter table public.requests add constraint requests_user_id_fkey
  foreign key (user_id) references public.users (id)
  on delete cascade on update cascade;

-- 2. Failed recovery attempts, counted per ID on the server (X1). The ID is
-- stored only as a SHA-256 hash. No client role can read this table.
create table private.recovery_attempts (
  id bigint generated always as identity primary key,
  public_id_hash bytea not null,
  attempted_at timestamptz not null default now()
);
create index recovery_attempts_lookup
  on private.recovery_attempts (public_id_hash, attempted_at);
revoke all on private.recovery_attempts from public, anon, authenticated;

-- 3. Helpers.
create function private.normalize_public_id(p text) returns text
language sql immutable set search_path = ''
as $$ select upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-z]', '', 'g')) $$;

create function private.normalize_phrase(p text) returns text
language sql immutable set search_path = ''
as $$ select lower(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'))) $$;

-- The caller is signed in anonymously and has no account row yet.
create function private.assert_fresh_anonymous() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or coalesce((select auth.jwt()) ->> 'is_anonymous', 'false') <> 'true' then
    raise exception 'anonymous session required' using errcode = '42501';
  end if;
  if exists (select 1 from public.users where id = uid) then
    raise exception 'account already exists' using errcode = '42501';
  end if;
  return uid;
end $$;

-- 12 random characters, Crockford base32 (no I, L, O, U): 60 bits. Not
-- related to the auth user ID. Shown to the user as XXXX-XXXX-XXXX.
create function private.new_public_id() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  bytes bytea;
  result text;
begin
  loop
    bytes := extensions.gen_random_bytes(12);
    result := '';
    for i in 0..11 loop
      result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.users where public_id = result);
  end loop;
  return result;
end $$;

-- 4. Register user: once, right after anonymous sign-in. Returns only the ID.
create function public.register_user(phrase text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := private.assert_fresh_anonymous();
  p text := private.normalize_phrase(phrase);
  pid text;
begin
  if p !~ '^[a-z]{3,8}( [a-z]{3,8}){5}$' then
    raise exception 'phrase must be six words' using errcode = '22023';
  end if;
  pid := private.new_public_id();
  insert into public.users (id, public_id, recovery_hash)
  values (uid, pid, extensions.crypt(p, extensions.gen_salt('bf', 10)));
  return pid;
end $$;

-- 5. Recover access: from a new anonymous session on another device.
-- Returns 'ok', 'invalid' or 'locked'. 'invalid' is the same for an unknown
-- ID and a wrong phrase. After 5 failures for one ID within 15 minutes,
-- every attempt for that ID returns 'locked', even with the right phrase.
-- Failures are recorded without raising errors, so they are not rolled back.
-- On success the account (users row, requests, own messages) moves to the
-- caller and the old anonymous auth user is deleted, which signs out the
-- old device.
create function public.recover_access(public_id text, phrase text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := private.assert_fresh_anonymous();
  pid text := private.normalize_public_id(public_id);
  p text := private.normalize_phrase(phrase);
  pid_hash bytea := extensions.digest(pid, 'sha256');
  old_id uuid;
  stored_hash text;
  failures int;
begin
  perform pg_advisory_xact_lock(hashtextextended('recover:' || pid, 0));
  delete from private.recovery_attempts where attempted_at < now() - interval '1 day';

  select count(*) into failures from private.recovery_attempts
  where public_id_hash = pid_hash and attempted_at > now() - interval '15 minutes';
  if failures >= 5 then
    return 'locked';
  end if;

  select u.id, u.recovery_hash into old_id, stored_hash
  from public.users u where u.public_id = pid;

  if old_id is null then
    -- Same work as a real check, so timing does not reveal unknown IDs.
    perform extensions.crypt(p, '$2a$10$abcdefghijklmnopqrstuuvVx6Hh8mG3kq6Yb7lJ0cS3n1QnUeS1a');
    insert into private.recovery_attempts (public_id_hash) values (pid_hash);
    return 'invalid';
  end if;

  if extensions.crypt(p, stored_hash) <> stored_hash then
    insert into private.recovery_attempts (public_id_hash) values (pid_hash);
    return 'invalid';
  end if;

  delete from private.recovery_attempts where public_id_hash = pid_hash;
  update public.users set id = uid where id = old_id;
  update public.messages set author_id = uid
  where author_id = old_id and author_role = 'user';
  delete from auth.users where id = old_id and is_anonymous;
  return 'ok';
end $$;

-- 6. Only signed-in clients call these two; the helpers are internal.
revoke all on function private.normalize_public_id(text), private.normalize_phrase(text),
  private.assert_fresh_anonymous(), private.new_public_id() from public, anon, authenticated;
revoke all on function public.register_user(text), public.recover_access(text, text)
  from public, anon;
grant execute on function public.register_user(text), public.recover_access(text, text)
  to authenticated;
