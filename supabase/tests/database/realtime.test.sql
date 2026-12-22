-- AAP-80: what supabase_realtime sends (docs/security/roles.md, Section 3).
-- Realtime does not check RLS for DELETE events, so the publication must not
-- send them. Run with `supabase test db`; everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(5);

select is((select pubinsert from pg_publication where pubname = 'supabase_realtime'),
          true, 'Realtime sends new rows');
select is((select pubupdate from pg_publication where pubname = 'supabase_realtime'),
          true, 'Realtime sends changed rows');
select is((select pubdelete from pg_publication where pubname = 'supabase_realtime'),
          false, 'Realtime sends no DELETE events');
select is((select pubtruncate from pg_publication where pubname = 'supabase_realtime'),
          false, 'Realtime sends no TRUNCATE events');
select is((select string_agg(schemaname || '.' || tablename, ', ' order by schemaname, tablename)
           from pg_publication_tables where pubname = 'supabase_realtime'),
          'public.messages, public.requests', 'only requests and messages are in Realtime');

select * from finish();
rollback;
