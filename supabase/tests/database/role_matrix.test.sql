-- AAP-60: the access matrix of docs/security/roles.md (NFR1, NFR2). Every
-- table of public, every operation and every role: other people's rows are
-- not read and not changed. Run with `supabase test db`; everything is rolled
-- back.
--
-- How a cell is checked. Each attempt runs as the role inside a block that is
-- always rolled back, so the cells do not affect each other. Afterwards the
-- owner of the database compares the foreign rows with their state before, so
-- a change counts even if the role cannot see it. UPDATE and DELETE run twice:
-- with a filter on the foreign rows and without any filter, because a filter
-- also needs the SELECT policies. A refusal is an error 42501 or, for SELECT,
-- UPDATE and DELETE, 0 foreign rows. Any other error fails the test.
--
-- Cells that admin_data.test.sql and admins_read_own.test.sql already check
-- are not repeated: they are listed in the table covered below.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(518);

-- 1. Fixtures. All data is made up.
create temp table actors (who text primary key, pos int, uid uuid, claims jsonb default '{}');
insert into actors (who, pos, uid) values
  ('anon', 1, null),
  ('user A', 2, 'a0000000-0000-0000-0000-00000000000a'),
  ('user B', 3, 'b0000000-0000-0000-0000-00000000000b'),
  ('specialist A', 4, '5a000000-0000-0000-0000-00000000005a'),
  ('specialist B', 5, '5b000000-0000-0000-0000-00000000005b'),
  ('switched-off specialist', 6, '5c000000-0000-0000-0000-00000000005c'),
  ('admin', 7, 'ad000000-0000-0000-0000-0000000000ad'),
  -- Signed in anonymously, not registered yet (roles.md, rule 4).
  ('new session', 8, 'c0000000-0000-0000-0000-00000000000c');
update actors set claims = '{"is_anonymous": true}' where who in ('user A', 'user B', 'new session');

insert into auth.users (id, aud, role, email, is_anonymous)
  select uid, 'authenticated', 'authenticated',
         case when claims = '{}' then replace(who, ' ', '.') || '@example.com' end, claims <> '{}'
  from actors where uid is not null;
insert into auth.users (id, aud, role, email, is_anonymous) values
  ('ad000000-0000-0000-0000-0000000000ae', 'authenticated', 'authenticated', 'admin2@example.com', false),
  ('0e000000-0000-0000-0000-00000000000e', 'authenticated', 'authenticated', 'spare@example.com', false);

insert into public.users (id, public_id, recovery_hash) values
  ('a0000000-0000-0000-0000-00000000000a', 'TESTAAP600AA', extensions.crypt('made up words for user aaa', extensions.gen_salt('bf', 4))),
  ('b0000000-0000-0000-0000-00000000000b', 'TESTAAP600BB', extensions.crypt('made up words for user bbb', extensions.gen_salt('bf', 4)));
insert into public.admins (user_id) values
  ('ad000000-0000-0000-0000-0000000000ad'), ('ad000000-0000-0000-0000-0000000000ae');
insert into public.specialists (id, user_id, role, display_name, is_active) values
  ('50000000-0000-0000-0000-00000000000a', '5a000000-0000-0000-0000-00000000005a', 'lawyer', 'Specialist A', true),
  ('50000000-0000-0000-0000-00000000000b', '5b000000-0000-0000-0000-00000000005b', 'psychologist', 'Specialist B', true),
  ('50000000-0000-0000-0000-00000000000c', '5c000000-0000-0000-0000-00000000005c', 'lawyer', 'Specialist C', false);

-- a1: user A, specialist A. b1: user B, specialist B. a2: like a1, closed.
-- a3: user A, waits without a specialist. c1: user B, closed, still assigned
-- to the switched-off specialist.
insert into public.requests (id, user_id, category, text) values
  ('e0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'legal', 'Made-up request a1'),
  ('e0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 'legal', 'Made-up request a2'),
  ('e0000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-00000000000a', 'legal', 'Made-up request a3'),
  ('e0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b', 'psych', 'Made-up request b1'),
  ('e0000000-0000-0000-0000-0000000000c1', 'b0000000-0000-0000-0000-00000000000b', 'legal', 'Made-up request c1');
insert into public.messages (request_id, author_id, author_role, text)
  select id, user_id, 'user', 'Made-up message' from public.requests;
update public.requests set specialist_id = null where id = 'e0000000-0000-0000-0000-0000000000a3';
update public.requests set specialist_id = '50000000-0000-0000-0000-00000000000c'
  where id = 'e0000000-0000-0000-0000-0000000000c1';
update public.requests set status = 'closed'
  where id in ('e0000000-0000-0000-0000-0000000000a2', 'e0000000-0000-0000-0000-0000000000c1');

insert into public.safe_points (id, type, name, phone, hours, source, verified_at, is_active)
  values ('f0000000-0000-0000-0000-000000000001', 'shelter', 'Hidden point', '000', '24/7', 'made up', '2026-12-01', false);
delete from public.guides where situation = 'locked_in' and language = 'en';
insert into public.guides (id, situation, language, steps, source, is_published)
  values ('f0000000-0000-0000-0000-000000000002', 'locked_in', 'en', array['1', '2', '3'], 'made up', false);
insert into public.resources (id, type, title, description, url, language, is_published)
  values ('f0000000-0000-0000-0000-000000000003', 'book', 'Hidden book', 'made up', 'https://example.com/', 'en', false);
insert into public.law_chunks (law_name, law_url, edition_date, article, text, content_hash, embedding)
  values ('Made-up law', 'https://adilet.zan.kz/', '2026-12-01', '1', 'made up', 'x',
          array_fill(0.1::real, array[384])::extensions.vector);
update public.settings set value = value || ' ';  -- makes rows in settings_history

-- 2. Helpers.
create function pg_temp.sign_in(actor text) returns void language plpgsql as $$
declare
  a record;
begin
  select * into strict a from actors where who = actor;
  if a.uid is null then
    perform set_config('request.jwt.claims', '{"role": "anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims',
      (a.claims || jsonb_build_object('sub', a.uid, 'role', 'authenticated'))::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.sign_out() returns void language sql as $$
  select set_config('request.jwt.claims', '', true);
  select set_config('role', 'postgres', true);
$$;

-- The key of a row, as text, for every table of the matrix.
create temp table tables (tbl text primary key, pos int, pk text);
insert into tables values
  ('users', 1, 'id::text'), ('specialists', 2, 'id::text'), ('admins', 3, 'user_id::text'),
  ('requests', 4, 'id::text'), ('messages', 5, 'id::text'), ('audit_events', 6, 'id::text'),
  ('safe_points', 7, 'id::text'), ('guides', 8, 'id::text'), ('resources', 9, 'id::text'),
  ('law_chunks', 10, 'id::text'), ('settings', 11, 'key'),
  ('settings_history', 12, $q$key || ':' || version$q$);

-- Rows of the table that are not the actor's own: not their account, not
-- their request and not a request assigned to them while they are active.
-- Everybody may read published content, so for SELECT only the unpublished
-- rows count there.
create function pg_temp.foreign_keys(actor text, t text, op text) returns text[] language plpgsql as $$
declare
  u uuid := (select uid from actors where who = actor);
  theirs constant text := $q$ select r.id from public.requests r where r.user_id is distinct from $1
    and not exists (select 1 from public.specialists s
                    where s.id = r.specialist_id and s.user_id = $1 and s.is_active) $q$;
  cond text := case
    when t = 'users' then 'id is distinct from $1'
    when t in ('specialists', 'admins') then 'user_id is distinct from $1'
    when t = 'requests' then 'id in (' || theirs || ')'
    when t = 'messages' then 'request_id in (' || theirs || ')'
    when t = 'safe_points' and op = 'SELECT' then '$1 is null or not is_active'
    when t in ('guides', 'resources') and op = 'SELECT' then '$1 is null or not is_published'
    else 'true' end;
  keys text[];
begin
  execute format('select array_agg(%s) from public.%I where %s',
                 (select pk from tables where tbl = t), t, cond) into keys using u;
  return coalesce(keys, '{}');
end $$;

create function pg_temp.snapshot(t text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute format('select coalesce(jsonb_object_agg(%s, x::text), ''{}'') from public.%I x',
                 (select pk from tables where tbl = t), t) into result;
  return result;
end $$;

-- Runs one statement as the actor and undoes it. Returns the number of
-- foreign rows read, changed or added, or 'error' with the SQLSTATE. A null
-- actor runs it as the owner of the database.
create function pg_temp.attempt(actor text, t text, op text, statement text, keys text[]) returns text
language plpgsql as $$
declare
  before jsonb := pg_temp.snapshot(t);
  after jsonb;
  seen text[];
  n int;
begin
  begin
    if actor is not null then perform pg_temp.sign_in(actor); end if;
    if op = 'SELECT' then
      execute format('select array_agg(k) from (%s) q(k)', statement) into seen;
    else
      execute statement;
      get diagnostics n = row_count;
    end if;
    perform pg_temp.sign_out();
    if op = 'SELECT' then
      select count(*) into n from unnest(keys) k where k = any (seen);
    elsif op <> 'INSERT' then
      after := pg_temp.snapshot(t);
      select count(*) into n from unnest(keys) k where before -> k is distinct from after -> k;
    end if;
    raise exception using errcode = 'AAP60', message = n::text;
  exception when others then
    return case sqlstate when 'AAP60' then sqlerrm else 'error ' || sqlstate end;
  end;
end $$;

-- 3. The attempts. {me}: the actor. {spare}: an account without a role.
-- {user}, {request}, {spec_uid}: another user, their request and its
-- specialist. {spec}: the actor's row in specialists. by_admin: the form that
-- the matrix allows where the admin has the operation; the other forms are
-- refused to the admin too.
create temp table attempts (id int generated always as identity, tbl text, op text, statement text,
                            by_admin boolean default true);
insert into attempts (tbl, op, statement)
  select tbl, 'SELECT', format('select %s from public.%I', pk, tbl) from tables
  union all
  select tbl, 'DELETE', format('delete from public.%I', tbl) from tables;
insert into attempts (tbl, op, statement, by_admin) values
  ('users', 'SELECT', 'select id::text from public.users where recovery_hash is not null', false),
  ('users', 'INSERT', $q$insert into public.users (id, public_id, recovery_hash) values ({spare}, 'X', 'x')$q$, false),
  ('users', 'UPDATE', $q$update public.users set recovery_hash = 'x'$q$, false),
  ('users', 'UPDATE', $q$update public.users set public_id = 'X' || public_id$q$, false),
  ('specialists', 'INSERT', $q$insert into public.specialists (user_id, role, display_name) values ({spare}, 'lawyer', 'N')$q$, false),
  ('specialists', 'UPDATE', $q$update public.specialists set display_name = 'N'$q$, true),
  ('specialists', 'UPDATE', 'update public.specialists set is_active = not is_active', true),
  ('specialists', 'UPDATE', $q$update public.specialists set role = 'psychologist'$q$, true),
  ('specialists', 'UPDATE', 'update public.specialists set user_id = {spare}', false),
  ('admins', 'INSERT', 'insert into public.admins (user_id) values ({spare})', false),
  ('admins', 'UPDATE', $q$update public.admins set created_at = '2020-01-01'$q$, false),
  ('requests', 'INSERT', $q$insert into public.requests (user_id, category, text) values ({user}, 'legal', 'x')$q$, false),
  ('requests', 'UPDATE', $q$update public.requests set status = 'closed'$q$, false),
  ('requests', 'UPDATE', $q$update public.requests set status = 'in_progress'$q$, false),
  ('requests', 'UPDATE', 'update public.requests set specialist_id = {spec}', false),
  ('requests', 'UPDATE', 'update public.requests set user_id = {me}', false),
  ('requests', 'UPDATE', $q$update public.requests set text = 'x'$q$, false),
  -- An upsert, which the API offers too.
  ('requests', 'UPDATE', $q$insert into public.requests (id, user_id, category, text) values ({request}, {me}, 'legal', 'x')
     on conflict (id) do update set status = 'closed'$q$, false),
  ('messages', 'INSERT', $q$insert into public.messages (request_id, author_id, author_role, text) values ({request}, {me}, 'user', 'x')$q$, false),
  ('messages', 'INSERT', $q$insert into public.messages (request_id, author_id, author_role, text) values ({request}, {me}, 'specialist', 'x')$q$, false),
  ('messages', 'INSERT', $q$insert into public.messages (request_id, author_id, author_role, text) values ({request}, {user}, 'user', 'x')$q$, false),
  ('messages', 'INSERT', $q$insert into public.messages (request_id, author_id, author_role, text) values ({request}, {spec_uid}, 'specialist', 'x')$q$, false),
  ('messages', 'UPDATE', $q$update public.messages set text = 'x'$q$, false),
  ('messages', 'UPDATE', 'update public.messages set author_id = {me}', false),
  ('audit_events', 'INSERT', $q$insert into public.audit_events (operation) values ('x')$q$, false),
  ('audit_events', 'UPDATE', $q$update public.audit_events set operation = 'x'$q$, false),
  ('safe_points', 'INSERT', $q$insert into public.safe_points (type, name, phone, hours, source, verified_at) values ('shelter', 'N', '000', '24/7', 'x', '2026-12-01')$q$, true),
  ('safe_points', 'UPDATE', $q$update public.safe_points set phone = '000 000'$q$, true),
  ('guides', 'INSERT', $q$insert into public.guides (situation, language, steps, source) values ('threatened', 'en', array['1', '2', '3'], 'x')$q$, true),
  ('guides', 'UPDATE', $q$update public.guides set steps = array['x', 'y', 'z']$q$, true),
  ('resources', 'INSERT', $q$insert into public.resources (type, title, description, url, language) values ('book', 'N', 'x', 'https://example.com/', 'en')$q$, true),
  ('resources', 'UPDATE', $q$update public.resources set url = 'https://example.com/x'$q$, true),
  ('law_chunks', 'INSERT', $q$insert into public.law_chunks (law_name, law_url, edition_date, article, text, content_hash, embedding)
     values ('N', 'https://adilet.zan.kz/', '2026-12-01', '2', 'x', 'x', array_fill(0.1::real, array[384])::extensions.vector)$q$, false),
  ('law_chunks', 'UPDATE', $q$update public.law_chunks set text = 'x'$q$, false),
  ('settings', 'INSERT', $q$insert into public.settings (key, value) values ('k', 'v')$q$, false),
  ('settings', 'UPDATE', $q$update public.settings set value = 'x'$q$, true),
  ('settings_history', 'INSERT', $q$insert into public.settings_history (key, version, value) values ('k', 1, 'x')$q$, false),
  ('settings_history', 'UPDATE', $q$update public.settings_history set value = 'x'$q$, false);

-- Users and specialists on the side of A attack b1, everybody else a1.
create function pg_temp.fill(statement text, actor text) returns text language sql as $$
  select replace(replace(replace(replace(replace(replace(statement,
    '{me}', quote_literal(coalesce(a.uid, '0e000000-0000-0000-0000-00000000000e')) || '::uuid'),
    '{spare}', $q$'0e000000-0000-0000-0000-00000000000e'::uuid$q$),
    '{user}', quote_literal(v.user_id) || '::uuid'),
    '{request}', quote_literal(v.id) || '::uuid'),
    '{spec_uid}', quote_literal(vs.user_id) || '::uuid'),
    '{spec}', coalesce(quote_literal(s.id), 'null') || '::uuid')
  from actors a
  join public.requests v on v.id = case when a.who in ('user A', 'specialist A')
    then 'e0000000-0000-0000-0000-0000000000b1'::uuid else 'e0000000-0000-0000-0000-0000000000a1'::uuid end
  join public.specialists vs on vs.id = v.specialist_id
  left join public.specialists s on s.user_id = a.uid
  where a.who = actor
$$;

-- One cell: 'deny' if every form is refused, 'allow' if every allowed form
-- works and the others are refused, otherwise what happened.
create function pg_temp.cell(actor text, t text, operation text, expected text) returns text
language plpgsql as $$
declare
  keys text[] := pg_temp.foreign_keys(actor, t, operation);
  a record;
  forms text[];
  s text;
  got text;
  refused boolean;
begin
  -- Without foreign rows a refusal would prove nothing.
  if operation <> 'INSERT' and cardinality(keys) = 0 then return 'no foreign rows'; end if;
  for a in select * from attempts x where x.tbl = t and x.op = operation order by id loop
    s := pg_temp.fill(a.statement, actor);
    forms := array[s];
    if operation in ('UPDATE', 'DELETE') and s not like 'insert%' then
      -- Without a filter this one stops at the actor's own closed request.
      if s like '%in_progress%' then forms := '{}'; end if;
      forms := forms || format('%s where %s = any (%L::text[])', s,
                               (select pk from tables where tbl = t), keys);
    end if;
    foreach s in array forms loop
      got := pg_temp.attempt(actor, t, operation, s, keys);
      refused := got = 'error 42501' or (got = '0' and operation <> 'INSERT');
      if expected = 'allow' and a.by_admin then
        if refused or got like 'error%' then return format('refused (%s): %s', got, s); end if;
      elsif not refused then
        return format('%s: %s', case when got like 'error%' then got else got || ' foreign rows' end, s);
      end if;
    end loop;
  end loop;
  return expected;
end $$;

-- 4. The attempts are real: without RLS and with all privileges every
-- statement works on foreign rows, so a refusal comes from the access rules.
select isnt_empty(format('select 1 where %L ~ ''^[1-9]''',
         pg_temp.attempt(null, a.tbl, a.op,
           pg_temp.fill(a.statement, 'user B') || case
             when a.op not in ('UPDATE', 'DELETE') or a.statement like 'insert%' then ''
             else format(' where %s = %L', t.pk, k.key) end,
           array[k.key])),
         format('control %s: %s %s', a.id, a.op, a.tbl))
from attempts a join tables t using (tbl)
cross join lateral (select case when a.tbl = 'requests' then 'e0000000-0000-0000-0000-0000000000a1'
                                else (pg_temp.foreign_keys('user B', a.tbl, a.op))[1] end as key) k
order by a.id;

-- 5. The matrix. Operations on foreign rows that the matrix allows; every
-- other cell is a refusal.
create temp table allowed (tbl text, who text, op text);
insert into allowed
  select t, 'admin', o
  from unnest(array['safe_points', 'guides', 'resources']) t,
       unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) o;
insert into allowed values
  ('specialists', 'admin', 'SELECT'), ('specialists', 'admin', 'UPDATE'),
  ('audit_events', 'admin', 'SELECT'), ('settings', 'admin', 'SELECT'),
  ('settings', 'admin', 'UPDATE'), ('settings_history', 'admin', 'SELECT');

-- Cells checked in the other files.
create temp table covered (file text, tbl text, who text, ops text[]);
insert into covered values
  ('admin_data', 'settings', 'anon', '{SELECT,UPDATE}'),
  ('admin_data', 'settings', 'user A', '{SELECT,INSERT,UPDATE,DELETE}'),
  ('admin_data', 'settings', 'specialist A', '{SELECT,INSERT,UPDATE}'),
  ('admin_data', 'settings', 'admin', '{SELECT,INSERT,UPDATE,DELETE}'),
  ('admin_data', 'settings_history', 'anon', '{SELECT}'),
  ('admin_data', 'settings_history', 'user A', '{SELECT,INSERT}'),
  ('admin_data', 'settings_history', 'specialist A', '{SELECT,INSERT}'),
  ('admin_data', 'settings_history', 'admin', '{SELECT,INSERT,UPDATE,DELETE}'),
  ('admin_data', 'specialists', 'user A', '{INSERT,UPDATE}'),
  ('admin_data', 'specialists', 'specialist A', '{INSERT}'),
  ('admin_data', 'specialists', 'admin', '{INSERT,DELETE}'),
  ('admin_data', 'audit_events', 'user A', '{SELECT}'),
  ('admin_data', 'audit_events', 'specialist A', '{SELECT}'),
  ('admin_data', 'audit_events', 'admin', '{SELECT}'),
  ('admins_read_own', 'admins', 'anon', '{SELECT}'),
  ('admins_read_own', 'admins', 'user A', '{SELECT,INSERT}'),
  ('admins_read_own', 'admins', 'specialist A', '{SELECT,INSERT,DELETE}'),
  ('admins_read_own', 'admins', 'admin', '{SELECT,INSERT,UPDATE,DELETE}');

select is(pg_temp.cell(a.who, t.tbl, o.op, e.expected), e.expected,
          format('%s | %s | %s | %s', t.tbl, a.who, o.op, e.expected))
from tables t cross join actors a
cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) with ordinality o(op, pos)
cross join lateral (select case when exists (select 1 from allowed w
    where w.tbl = t.tbl and w.who = a.who and w.op = o.op) then 'allow' else 'deny' end as expected) e
where not exists (select 1 from covered c where c.tbl = t.tbl and c.who = a.who and o.op = any (c.ops))
order by t.pos, a.pos, o.pos;

-- 6. Nothing is missing: a new table, or a new function that a client may
-- call, fails here until the matrix has it.
select set_eq($$select c.relname::text from pg_class c
                where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')$$,
              'select tbl from tables', 'the matrix has every table and view of public');
select is_empty($$select relname from pg_class where relnamespace = 'public'::regnamespace
                  and relkind in ('r', 'p') and not relrowsecurity$$, 'RLS is on for every table');
select is_empty($$select t.tbl, p from tables t,
                    unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p
                  where has_any_column_privilege('anon', 'public.' || t.tbl, p)
                  union all
                  select t.tbl, p from tables t, unnest(array['DELETE', 'TRUNCATE', 'TRIGGER']) p
                  where has_table_privilege('anon', 'public.' || t.tbl, p)$$,
                'anon has no privilege on any table');
select is_empty($$select tbl from tables, unnest(array['TRUNCATE', 'TRIGGER']) p
                  where has_table_privilege('authenticated', 'public.' || tbl, p)$$,
                'authenticated cannot TRUNCATE, which RLS does not stop');
select is_empty($$select oid::regprocedure from pg_proc
                  where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
                    and has_function_privilege('anon', oid, 'execute')$$,
                'anon can call no function');
select set_eq($$select oid::regprocedure::text from pg_proc
                where pronamespace = 'public'::regnamespace
                  and has_function_privilege('authenticated', oid, 'execute')$$,
              array['register_user(text)', 'recover_access(text,text)', 'delete_request(uuid)',
                    'delete_my_account()'],
              'signed-in clients can call only the four functions checked below');
select ok(not has_table_privilege('authenticated', 'private.recovery_attempts', 'SELECT')
          and not has_table_privilege('anon', 'private.recovery_attempts', 'SELECT'),
          'no client reads the recovery attempts');

-- 7. Own access works, so the refusals above are not a closed database
-- (roles.md, Section 5, the allow cells of rows 1, 3, 5, 6, 10, 11, 16, 25, 32).
create function pg_temp.sees(actor text, statement text) returns text[] language plpgsql as $$
declare
  result text[];
begin
  perform pg_temp.sign_in(actor);
  execute format('select array_agg(k order by k) from (%s) q(k)', statement) into result;
  perform pg_temp.sign_out();
  return coalesce(result, '{}');
end $$;
select is(pg_temp.sees(who, 'select right(id::text, 2) from public.requests'), expected,
          who || ' sees exactly these requests: ' || expected::text)
from (values ('user A', '{a1,a2,a3}'::text[]), ('user B', '{b1,c1}'), ('specialist A', '{a1,a2}'),
             ('specialist B', '{b1}')) v(who, expected);
select is(pg_temp.sees(who, 'select right(request_id::text, 2) from public.messages'), expected,
          who || ' sees exactly the messages of these requests: ' || expected::text)
from (values ('user A', '{a1,a2,a3}'::text[]), ('user B', '{b1,c1}'), ('specialist A', '{a1,a2}'),
             ('specialist B', '{b1}')) v(who, expected);
select is(pg_temp.sees('user A', 'select public_id from public.users'), '{TESTAAP600AA}',
          'user A reads their own row in users');
select is(pg_temp.sees(who, 'select display_name from public.specialists'), array[expected],
          who || ' reads their own row in specialists')
from (values ('specialist A', 'Specialist A'), ('specialist B', 'Specialist B'),
             ('switched-off specialist', 'Specialist C')) v(who, expected);
select ok(cardinality(pg_temp.sees(who, 'select id::text from public.safe_points')) > 0
          and cardinality(pg_temp.sees(who, 'select id::text from public.guides')) > 0
          and cardinality(pg_temp.sees(who, 'select id::text from public.resources')) > 0,
          who || ' reads the published content')
from actors where uid is not null order by pos;

-- What one actor may do with one request or message. 'ok' or the SQLSTATE;
-- undone like in attempt().
create function pg_temp.outcome(actor text, statement text) returns text language plpgsql as $$
declare
  n int;
begin
  begin
    perform pg_temp.sign_in(actor);
    execute statement;
    get diagnostics n = row_count;
    raise exception using errcode = 'AAP60', message = case n when 0 then '0 rows' else 'ok' end;
  exception when others then
    return case sqlstate when 'AAP60' then sqlerrm else sqlstate end;
  end;
end $$;
select is(pg_temp.outcome(who, statement), expected, format('%s, own rows: %s', who, what))
from (values
  ('user A', 'creates a request (row 3)', 'ok', $$insert into public.requests (user_id, category, text)
     values ('a0000000-0000-0000-0000-00000000000a', 'legal', 'x')$$),
  ('user A', 'closes request a1 (row 32)', 'ok',
     $$update public.requests set status = 'closed' where right(id::text, 2) = 'a1'$$),
  ('user A', 'cannot take request a1 into work (row 6)', '42501',
     $$update public.requests set status = 'in_progress' where right(id::text, 2) = 'a1'$$),
  ('user A', 'cannot choose the specialist (row 7)', '42501', 'update public.requests set specialist_id = null'),
  ('user A', 'cannot change the text of a request (row 7)', '42501', $$update public.requests set text = 'x'$$),
  ('user A', 'cannot delete a request directly (row 8)', '0 rows', 'delete from public.requests'),
  ('user A', 'writes in request a1 (row 11)', 'ok', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'user', 'x')$$),
  ('user A', 'cannot write in a1 as the specialist (row 12)', '42501', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a1', '5a000000-0000-0000-0000-00000000005a', 'specialist', 'x')$$),
  ('user A', 'cannot take the specialist role in a1 (row 12)', '42501', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'specialist', 'x')$$),
  ('user A', 'cannot edit a message (row 13)', '42501', $$update public.messages set text = 'x'$$),
  ('user A', 'cannot delete a message (row 13)', '42501', 'delete from public.messages'),
  ('user A', 'cannot write in the closed request a2 (row 35)', '22023', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 'user', 'x')$$),
  ('specialist A', 'takes request a1 into work (row 6)', 'ok',
     $$update public.requests set status = 'in_progress' where right(id::text, 2) = 'a1'$$),
  ('specialist A', 'closes request a1 (row 32)', 'ok',
     $$update public.requests set status = 'closed' where right(id::text, 2) = 'a1'$$),
  ('specialist A', 'cannot open the closed request a2 again (FR5-N3)', '22023',
     $$update public.requests set status = 'in_progress' where right(id::text, 2) = 'a2'$$),
  ('specialist A', 'cannot hand request a1 over (row 7)', '42501', 'update public.requests set specialist_id = null'),
  ('specialist A', 'cannot change the text of a request (row 7)', '42501', $$update public.requests set text = 'x'$$),
  ('specialist A', 'cannot delete a request (row 8)', '0 rows', 'delete from public.requests'),
  ('specialist A', 'writes in request a1 (row 11)', 'ok', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a1', '5a000000-0000-0000-0000-00000000005a', 'specialist', 'x')$$),
  ('specialist A', 'cannot write in a1 as the user (row 12)', '42501', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'user', 'x')$$),
  ('specialist A', 'cannot edit a message (row 13)', '42501', $$update public.messages set text = 'x'$$),
  ('specialist A', 'cannot delete a message (row 13)', '42501', 'delete from public.messages'),
  ('specialist A', 'cannot write in the closed request a2 (row 35)', '22023', $$insert into public.messages (request_id, author_id, author_role, text)
     values ('e0000000-0000-0000-0000-0000000000a2', '5a000000-0000-0000-0000-00000000005a', 'specialist', 'x')$$),
  ('specialist A', 'cannot create a request (row 3)', '42501', $$insert into public.requests (user_id, category, text)
     values ('5a000000-0000-0000-0000-00000000005a', 'legal', 'x')$$),
  ('specialist B', 'cannot create a request (row 3)', '42501', $$insert into public.requests (user_id, category, text)
     values ('5b000000-0000-0000-0000-00000000005b', 'legal', 'x')$$),
  ('admin', 'cannot create a request (row 3)', '42501', $$insert into public.requests (user_id, category, text)
     values ('ad000000-0000-0000-0000-0000000000ad', 'legal', 'x')$$),
  ('new session', 'cannot create a request (rule 4)', '42501', $$insert into public.requests (user_id, category, text)
     values ('c0000000-0000-0000-0000-00000000000c', 'legal', 'x')$$),
  ('switched-off specialist', 'cannot switch themselves on', '0 rows', 'update public.specialists set is_active = true')
) v(who, what, expected, statement);

-- 8. Values that the server sets: the client's choice has no effect.
select pg_temp.sign_in('user A');
insert into public.requests (id, user_id, category, text, status, specialist_id, closed_at)
  values ('e0000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-00000000000a', 'psych', 'x',
          'answered', '50000000-0000-0000-0000-00000000000a', '2026-01-01');
select pg_temp.sign_out();
select results_eq($$select status::text, specialist_id, closed_at from public.requests
                    where right(id::text, 2) = 'a4'$$,
                  $$values ('new', '50000000-0000-0000-0000-00000000000b'::uuid, null::timestamptz)$$,
                  'status, specialist and closing time come from the server');
delete from public.requests where right(id::text, 2) = 'a4';

-- 9. A role written into the account's own metadata gives nothing (row 22).
update actors set claims = claims || '{"user_metadata": {"role": "admin", "is_admin": true, "specialist": true}}'
  where who = 'user B';
select is(pg_temp.cell('user B', t, o, 'deny'), 'deny', format('claimed role in metadata: %s %s', o, t))
from (values ('requests', 'SELECT'), ('messages', 'SELECT'), ('users', 'SELECT'), ('audit_events', 'SELECT'),
             ('specialists', 'UPDATE'), ('safe_points', 'UPDATE')) v(t, o);

-- 10. Functions that signed-in clients may call. Nobody reaches another
-- account's data through them; the owner can. The four functions together
-- write users, requests, messages and auth.users.
create function pg_temp.others(keep uuid) returns text language sql as $$
  select md5(concat(
    (select string_agg(x::text, '|' order by id) from public.users x where id is distinct from keep),
    (select string_agg(x::text, '|' order by id) from public.requests x where user_id is distinct from keep),
    (select string_agg(x::text, '|' order by m.id) from public.messages m
       join public.requests r on r.id = m.request_id and r.user_id is distinct from keep
       cross join lateral (select m.*) x),
    (select string_agg(id::text, '|' order by id) from auth.users where id is distinct from keep)))
$$;
-- 'refused', 'only own data' or 'FOREIGN DATA CHANGED', with the value that
-- the function returned.
create function pg_temp.call(actor text, statement text) returns text language plpgsql as $$
declare
  me uuid := (select uid from actors where who = actor);
  before text := pg_temp.others(me);
  value text;
begin
  begin
    perform pg_temp.sign_in(actor);
    execute statement into value;
    perform pg_temp.sign_out();
    raise exception using errcode = 'AAP60', message = case
      when pg_temp.others(me) is distinct from before then 'FOREIGN DATA CHANGED'
      else btrim('only own data ' || coalesce(value, '')) end;
  exception when others then
    return case when sqlstate = 'AAP60' then sqlerrm
                when sqlstate in ('42501', 'P0002') then 'refused' else sqlstate end;
  end;
end $$;
select is(pg_temp.call(who, $$select public.delete_request('e0000000-0000-0000-0000-0000000000a1')$$),
          case who when 'user A' then 'only own data' else 'refused' end, 'delete_request(a1): ' || who)
from actors order by pos;
select is(pg_temp.call(who, 'select public.delete_my_account()'),
          case when who in ('user A', 'user B') then 'only own data' else 'refused' end,
          'delete_my_account(): ' || who)
from actors order by pos;
select is(pg_temp.call(who, $$select public.register_user('one two three four five six') is not null$$),
          case who when 'new session' then 'only own data true' else 'refused' end, 'register_user(): ' || who)
from actors order by pos;
select is(pg_temp.call(who, $$select public.recover_access('TESTAAP600AA', 'wrong wrong wrong wrong wrong wrong')$$),
          case who when 'new session' then 'only own data invalid' else 'refused' end,
          'recover_access(ID of user A, wrong phrase): ' || who)
from actors order by pos;
select is(pg_temp.call('new session', $$select public.recover_access('TESTAAP600ZZ', 'wrong wrong wrong wrong wrong wrong')$$),
          'only own data invalid', 'recover_access gives the same answer for an unknown ID');
select is(pg_temp.call('user A', $$select public.recover_access('TESTAAP600BB', 'made up words for user bbb')$$),
          'refused', 'a registered user cannot take over an account, even with the right phrase');
-- create_specialist_row: the other roles are in admin_data.test.sql.
select is(pg_temp.call(who, $$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                              '0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$),
          'refused', 'create_specialist_row(): ' || who)
from actors where who in ('user B', 'specialist B', 'switched-off specialist', 'new session') order by pos;
select is(pg_temp.call(who, $$select count(*) from public.match_law_chunks(
                              array_fill(0.1::real, array[384])::extensions.vector, 5)$$),
          'refused', 'match_law_chunks(): ' || who)
from actors order by pos;

-- 11. A second active specialist of the same role (FR6-N2). Switched on
-- again, specialist C gets the waiting request a3 and the old c1, but not
-- the requests of specialist A.
update public.specialists set is_active = true where id = '50000000-0000-0000-0000-00000000000c';
select is(pg_temp.sees('switched-off specialist', 'select right(id::text, 2) from public.requests'),
          '{a3,c1}', 'another active lawyer does not see the requests of specialist A');
select is(pg_temp.cell('switched-off specialist', t, o, 'deny'), 'deny',
          format('another active lawyer: %s %s', o, t))
from (values ('requests', 'SELECT'), ('requests', 'UPDATE'), ('messages', 'SELECT'), ('messages', 'INSERT')) v(t, o);

select * from finish();
rollback;
