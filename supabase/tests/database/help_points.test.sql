-- AAP-54: the help points in Astana are loaded and complete (FR9,
-- docs/content/help-points.md). Run with `supabase test db`; everything is
-- rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(9);

-- 1. At least 10 active points.
select cmp_ok((select count(*) from public.safe_points where is_active)::int, '>=', 10,
              'at least 10 active help points');

-- 2. Every active point has a phone, hours, a source and a check date.
select is_empty($$select name from public.safe_points
                  where is_active and (btrim(phone) = '' or phone is null)$$,
                'every active point has a phone');
select is_empty($$select name from public.safe_points
                  where is_active and (btrim(hours) = '' or hours is null)$$,
                'every active point has hours');
select is_empty($$select name from public.safe_points
                  where is_active and (btrim(source) = '' or source is null)$$,
                'every active point has a source');
select is_empty($$select name from public.safe_points
                  where is_active and (verified_at is null or verified_at > current_date)$$,
                'every active point has a check date that is not in the future');

-- 3. A point without an address has no coordinates (AAP-42), and a point
-- with an address has both.
select is_empty($$select name from public.safe_points
                  where address is null and (lat is not null or lng is not null)$$,
                'points without an address have no coordinates');
select is_empty($$select name from public.safe_points
                  where is_active and address is not null and (lat is null or lng is null)$$,
                'active points with an address have coordinates');

-- 4. The SOS numbers are not help points, and no point is listed twice.
select is_empty($$select name from public.safe_points
                  where regexp_replace(phone, '\D', '', 'g') in ('102', '112', '111', '150')$$,
                'no SOS number is a help point');
select is_empty($$select name from public.safe_points group by name having count(*) > 1$$,
                'no help point is listed twice');

select * from finish();
rollback;
