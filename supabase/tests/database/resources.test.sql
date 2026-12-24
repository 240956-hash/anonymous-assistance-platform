-- AAP-58: the resources are loaded and complete (FR11,
-- docs/content/resources.md). Run with `supabase test db`; everything is
-- rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(4);

-- 1. At least 12 published resources.
select cmp_ok((select count(*) from public.resources where is_published)::int, '>=', 12,
              'at least 12 published resources');

-- 2. The table allows http, the published content does not use it.
select is_empty($$select title from public.resources
                  where is_published and url !~ '^https://'$$,
                'every published resource has an https link');

-- 3. Podcasts, books and articles are all there.
select set_eq($$select distinct type::text from public.resources where is_published$$,
              array['podcast', 'book', 'article'],
              'all three types are published');

-- 4. No link is listed twice.
select is_empty($$select url from public.resources group by url having count(*) > 1$$,
                'no resource is listed twice');

select * from finish();
rollback;
