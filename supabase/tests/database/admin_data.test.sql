-- AAP-48: who may read and change the settings and their history, who may
-- create specialists, and the audit of specialist and setting changes
-- (docs/security/roles.md, rows 17 to 21, 23, 28 and 36). Run with
-- `supabase test db`; everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(70);

-- Fixtures: user A, specialist A, an admin, and a fresh auth account N for
-- a new specialist. IDs are fixed so the checks can name them.
insert into auth.users (id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-00000000000a', 'authenticated', 'authenticated', null, true),
  ('5a000000-0000-0000-0000-00000000005a', 'authenticated', 'authenticated', 'spec.a@example.com', false),
  ('ad000000-0000-0000-0000-0000000000ad', 'authenticated', 'authenticated', 'admin@example.com', false),
  ('0e000000-0000-0000-0000-00000000000e', 'authenticated', 'authenticated', 'new@example.com', false);
insert into public.users (id, public_id, recovery_hash)
  values ('a0000000-0000-0000-0000-00000000000a', 'TEST-AAP48', 'not-a-real-hash');
insert into public.specialists (id, user_id, role, display_name) values
  ('5b000000-0000-0000-0000-00000000005b', '5a000000-0000-0000-0000-00000000005a', 'lawyer', 'Specialist A');
insert into public.admins (user_id) values ('ad000000-0000-0000-0000-0000000000ad');

create function pg_temp.sign_in(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.sign_out() returns void language sql as $$
  select set_config('request.jwt.claims', '', true);
  select set_config('role', 'postgres', true);
$$;

-- 1. Initial values: both prompts are there, at version 1.
select is((select count(*)::int from public.settings
           where key in ('ai_lawyer_system_prompt', 'ai_lawyer_rewrite_prompt') and version = 1),
          2, 'both prompts are seeded at version 1');
select ok((select value from public.settings where key = 'ai_lawyer_system_prompt')
          like 'Ты помогаешь людям, пострадавшим от домашнего насилия%',
          'the answer prompt is the current one');
select is_empty($$select 1 from pg_publication_tables where tablename = 'settings'$$,
                'settings is not sent through Realtime');

-- 2. anon: no access to settings or to the function.
set local role anon;
select throws_ok($$select * from public.settings$$, '42501', null, 'anon cannot read settings');
select throws_ok($$update public.settings set value = 'x'$$, '42501', null, 'anon cannot change settings');
select throws_ok($$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   '0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'anon cannot call create_specialist_row');
reset role;

-- 3. User A and specialist A: see no settings, change nothing, cannot create
-- specialists in any way, and cannot read the audit.
select pg_temp.sign_in('a0000000-0000-0000-0000-00000000000a');
select is_empty($$select * from public.settings$$, 'user cannot read settings');
select is_empty($$update public.settings set value = 'x' returning key$$, 'user cannot change the prompt');
select throws_ok($$insert into public.settings (key, value) values ('k', 'v')$$, '42501', null,
                 'user cannot add a setting');
select throws_ok($$delete from public.settings$$, '42501', null, 'user cannot delete settings');
select throws_ok($$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   '0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'user cannot call create_specialist_row');
select throws_ok($$insert into public.specialists (user_id, role, display_name)
                   values ('0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'user cannot insert a specialist directly');
select is_empty($$update public.specialists set display_name = 'x' returning id$$,
                'user cannot change specialists');
select is_empty($$select * from public.audit_events$$, 'user cannot read the audit');
select pg_temp.sign_out();

select pg_temp.sign_in('5a000000-0000-0000-0000-00000000005a');
select is_empty($$select * from public.settings$$, 'specialist cannot read settings');
select is_empty($$update public.settings set value = 'x' returning key$$, 'specialist cannot change the prompt');
select throws_ok($$insert into public.settings (key, value) values ('k', 'v')$$, '42501', null,
                 'specialist cannot add a setting');
select throws_ok($$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   '0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'specialist cannot call create_specialist_row');
select throws_ok($$insert into public.specialists (user_id, role, display_name)
                   values ('0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'specialist cannot insert a specialist directly');
select is_empty($$update public.specialists set role = 'psychologist' returning id$$,
                'specialist cannot change their own row');
select is_empty($$select * from public.audit_events$$, 'specialist cannot read the audit');
select pg_temp.sign_out();

select is((select value from public.settings where key = 'ai_lawyer_rewrite_prompt')
          like 'Ты помогаешь искать статьи%', true, 'the prompt is unchanged after their attempts');
select is((select count(*)::int from public.specialists), 1, 'no specialist was added by them');

-- 4. Admin: reads and changes the value; version and date follow; the key,
-- the version and the rows themselves cannot be changed by hand.
select pg_temp.sign_in('ad000000-0000-0000-0000-0000000000ad');
select is((select count(*)::int from public.settings), 2, 'admin reads the settings');
select is((select version from public.settings where key = 'ai_lawyer_rewrite_prompt'), 1,
          'version before the change');
select lives_ok($$update public.settings set value = 'new rewrite prompt'
                  where key = 'ai_lawyer_rewrite_prompt'$$, 'admin changes the prompt');
select is((select version from public.settings where key = 'ai_lawyer_rewrite_prompt'), 2,
          'the change raises the version');
select is((select updated_at from public.settings where key = 'ai_lawyer_rewrite_prompt'), now(),
          'the change sets the date');
select lives_ok($$update public.settings set value = 'new rewrite prompt'
                  where key = 'ai_lawyer_rewrite_prompt'$$, 'admin saves the same text again');
select is((select version from public.settings where key = 'ai_lawyer_rewrite_prompt'), 2,
          'the same text does not raise the version');
select throws_ok($$update public.settings set version = 10$$, '42501', null,
                 'admin cannot set the version');
select throws_ok($$update public.settings set key = 'other'$$, '42501', null,
                 'admin cannot rename a setting');
select throws_ok($$update public.settings set value = '' where key = 'ai_lawyer_system_prompt'$$,
                 '23514', null, 'an empty prompt is rejected');
select throws_ok($$insert into public.settings (key, value) values ('k', 'v')$$, '42501', null,
                 'admin cannot add a setting');
select throws_ok($$delete from public.settings$$, '42501', null, 'admin cannot delete settings');
select throws_ok($$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   '0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'admin cannot call create_specialist_row without the service');
select throws_ok($$insert into public.specialists (user_id, role, display_name)
                   values ('0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', null, 'admin cannot insert a specialist directly');
select pg_temp.sign_out();

-- 4a. History: the admin's change kept the old text with its version and the
-- admin, and the audit names the key and the new version, without text.
select is((select count(*)::int from public.settings_history), 1,
          'only the admin''s change is in the history, not the same text or failed attempts');
select ok((select value like 'Ты помогаешь искать статьи%' and version = 1
                  and actor_id = 'ad000000-0000-0000-0000-0000000000ad'
           from public.settings_history where key = 'ai_lawyer_rewrite_prompt'),
          'the history keeps the replaced text, its version and the admin');
select is((select changed_at from public.settings_history where key = 'ai_lawyer_rewrite_prompt'),
          now(), 'the history keeps the time of the change');
select is((select count(*)::int from public.audit_events
           where operation = 'setting_changed'
             and actor_id = 'ad000000-0000-0000-0000-0000000000ad'
             and details = '{"key": "ai_lawyer_rewrite_prompt", "version": 2}'::jsonb),
          1, 'the change is audited with the admin, the key and the new version');
select ok(not exists (select 1 from public.audit_events
                      where details ? 'value' or details::text like '%Ты помогаешь%'
                         or details::text like '%new rewrite prompt%'),
          'the audit holds no prompt text');
select is_empty($$select 1 from pg_publication_tables where tablename = 'settings_history'$$,
                'settings_history is not sent through Realtime');

select pg_temp.sign_in('ad000000-0000-0000-0000-0000000000ad');
select is((select count(*)::int from public.settings_history), 1, 'admin reads the history');
select throws_ok($$insert into public.settings_history (key, version, value)
                   values ('ai_lawyer_rewrite_prompt', 9, 'x')$$, '42501', null,
                 'admin cannot add to the history');
select throws_ok($$update public.settings_history set value = 'x'$$, '42501', null,
                 'admin cannot change the history');
select throws_ok($$delete from public.settings_history$$, '42501', null,
                 'admin cannot delete the history');
select pg_temp.sign_out();

select pg_temp.sign_in('a0000000-0000-0000-0000-00000000000a');
select is_empty($$select * from public.settings_history$$, 'user cannot read the history');
select throws_ok($$insert into public.settings_history (key, version, value) values ('k', 1, 'x')$$,
                 '42501', null, 'user cannot add to the history');
select pg_temp.sign_out();

select pg_temp.sign_in('5a000000-0000-0000-0000-00000000005a');
select is_empty($$select * from public.settings_history$$, 'specialist cannot read the history');
select throws_ok($$insert into public.settings_history (key, version, value) values ('k', 1, 'x')$$,
                 '42501', null, 'specialist cannot add to the history');
select pg_temp.sign_out();

set local role anon;
select throws_ok($$select * from public.settings_history$$, '42501', null,
                 'anon cannot read the history');
reset role;

-- A change with the secret key or SQL is kept too, without an actor.
set local role service_role;
update public.settings set value = 'changed by the service' where key = 'ai_lawyer_system_prompt';
reset role;
select ok((select actor_id is null and version = 1 and value like 'Ты помогаешь людям%'
           from public.settings_history where key = 'ai_lawyer_system_prompt'),
          'a change without a signed-in admin is kept without an actor');

-- 5. The service (service_role, no auth.uid()) reads the prompts and creates
-- specialists only for an admin.
set local role service_role;
select is((select value from public.settings where key = 'ai_lawyer_rewrite_prompt'),
          'new rewrite prompt', 'the service reads the current prompt');
select throws_ok($$select public.create_specialist_row('a0000000-0000-0000-0000-00000000000a',
                   '0e000000-0000-0000-0000-00000000000e', 'lawyer', 'N')$$,
                 '42501', 'not allowed', 'a user named as the admin is refused');
select throws_ok($$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   'a0000000-0000-0000-0000-00000000000a', 'lawyer', 'N')$$,
                 '22023', null, 'an app user cannot become a specialist');
select throws_ok($$select public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   '0e000000-0000-0000-0000-00000000000e', 'lawyer', '   ')$$,
                 '22023', null, 'an empty name is refused');
select is((select (public.create_specialist_row('ad000000-0000-0000-0000-0000000000ad',
                   '0e000000-0000-0000-0000-00000000000e', 'psychologist', '  New   Psychologist ')).display_name),
          'New Psychologist', 'admin through the service creates a specialist');
reset role;

select is((select role::text from public.specialists
           where user_id = '0e000000-0000-0000-0000-00000000000e'),
          'psychologist', 'the new row has the chosen role');
select is((select actor_id from public.audit_events
           where operation = 'specialist_created'
             and object_id = (select id from public.specialists
                              where user_id = '0e000000-0000-0000-0000-00000000000e')),
          'ad000000-0000-0000-0000-0000000000ad'::uuid, 'the creation is audited with the admin');
select is(current_setting('app.actor_id', true), '', 'the actor does not outlive the function');

-- 6. The admin renames specialists and switches them off, audited with the
-- admin, but cannot delete their rows (AAP-82).
select pg_temp.sign_in('ad000000-0000-0000-0000-0000000000ad');
select lives_ok($$update public.specialists set display_name = 'Specialist A2'
                  where id = '5b000000-0000-0000-0000-00000000005b'$$, 'admin renames specialist A');
select throws_ok($$delete from public.specialists where id = '5b000000-0000-0000-0000-00000000005b'$$,
                 '42501', null, 'admin cannot delete specialist A');
select results_eq($$update public.specialists set is_active = false
                    where id = '5b000000-0000-0000-0000-00000000005b' returning is_active$$,
                  array[false], 'admin switches specialist A off');
select is((select count(*)::int from public.audit_events
           where object_id = '5b000000-0000-0000-0000-00000000005b'
             and actor_id = 'ad000000-0000-0000-0000-0000000000ad'
             and operation = 'specialist_updated'),
          2, 'both changes are audited with the admin');
select pg_temp.sign_out();

-- 7. service_role still deletes a row, and deleting an auth account still
-- removes its row (FK cascade). Both are audited without an actor.
set local role service_role;
select lives_ok($$delete from public.specialists where id = '5b000000-0000-0000-0000-00000000005b'$$,
                'service_role deletes specialist A');
reset role;
select lives_ok($$delete from auth.users where id = '0e000000-0000-0000-0000-00000000000e'$$,
                'the auth account of the new specialist is deleted');
select is_empty($$select 1 from public.specialists$$, 'both specialists rows are gone');
select is((select count(*)::int from public.audit_events
           where operation = 'specialist_deleted' and actor_id is null),
          2, 'both deletions are audited without an actor');

select pg_temp.sign_in('ad000000-0000-0000-0000-0000000000ad');
select is((select count(*)::int from public.audit_events where operation like 'specialist_%'), 6,
          'admin reads the audit');
select pg_temp.sign_out();

select * from finish();
rollback;
