-- AAP-76: an admin reads only their own row in admins; nobody else reads it
-- and no client writes it (docs/security/roles.md, row 29 and rule 7). Run
-- with `supabase test db`; everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(12);

insert into auth.users (id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-00000000000a', 'authenticated', 'authenticated', null, true),
  ('5a000000-0000-0000-0000-00000000005a', 'authenticated', 'authenticated', 'spec.a@example.com', false),
  ('ad000000-0000-0000-0000-0000000000ad', 'authenticated', 'authenticated', 'admin@example.com', false),
  ('ad000000-0000-0000-0000-0000000000ae', 'authenticated', 'authenticated', 'admin2@example.com', false);
insert into public.users (id, public_id, recovery_hash)
  values ('a0000000-0000-0000-0000-00000000000a', 'TEST-AAP76', 'not-a-real-hash');
insert into public.specialists (user_id, role, display_name)
  values ('5a000000-0000-0000-0000-00000000005a', 'lawyer', 'Specialist A');
insert into public.admins (user_id) values
  ('ad000000-0000-0000-0000-0000000000ad'), ('ad000000-0000-0000-0000-0000000000ae');

create function pg_temp.sign_in(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.sign_out() returns void language sql as $$
  select set_config('request.jwt.claims', '', true);
  select set_config('role', 'postgres', true);
$$;

-- 1. anon reads nothing.
set local role anon;
select throws_ok($$select user_id from public.admins$$, '42501', null, 'anon cannot read admins');
reset role;

-- 2. A user and a specialist see no rows.
select pg_temp.sign_in('a0000000-0000-0000-0000-00000000000a');
select is_empty($$select user_id from public.admins$$, 'user sees no admins');
select pg_temp.sign_out();
select pg_temp.sign_in('5a000000-0000-0000-0000-00000000005a');
select is_empty($$select user_id from public.admins$$, 'specialist sees no admins');
select pg_temp.sign_out();

-- 3. An admin sees their own row only, and only the user_id column.
select pg_temp.sign_in('ad000000-0000-0000-0000-0000000000ad');
select results_eq($$select user_id from public.admins$$,
                  $$values ('ad000000-0000-0000-0000-0000000000ad'::uuid)$$,
                  'admin sees only their own row');
select is_empty($$select user_id from public.admins where user_id = 'ad000000-0000-0000-0000-0000000000ae'$$,
                'admin does not see another admin');
select throws_ok($$select created_at from public.admins$$, '42501', null,
                 'admin cannot read other columns');

-- 4. Nobody writes admins from a client, the admin included.
select throws_ok($$insert into public.admins (user_id) values ('5a000000-0000-0000-0000-00000000005a')$$,
                 '42501', null, 'admin cannot add an admin');
select throws_ok($$update public.admins set user_id = user_id$$, '42501', null, 'admin cannot change admins');
select throws_ok($$delete from public.admins$$, '42501', null, 'admin cannot delete admins');
select pg_temp.sign_out();

select pg_temp.sign_in('5a000000-0000-0000-0000-00000000005a');
select throws_ok($$insert into public.admins (user_id) values ('5a000000-0000-0000-0000-00000000005a')$$,
                 '42501', null, 'specialist cannot make themselves an admin');
select throws_ok($$delete from public.admins$$, '42501', null, 'specialist cannot delete admins');
select pg_temp.sign_out();

select pg_temp.sign_in('a0000000-0000-0000-0000-00000000000a');
select throws_ok($$insert into public.admins (user_id) values ('a0000000-0000-0000-0000-00000000000a')$$,
                 '42501', null, 'user cannot make themselves an admin');
select pg_temp.sign_out();

select * from finish();
rollback;
