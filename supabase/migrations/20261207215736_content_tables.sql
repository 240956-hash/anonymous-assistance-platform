-- AAP-42: help points, guides and resources (ТЗ section 6; FR9, FR10, FR11).
-- Signed-in users and specialists read published rows; only the admin
-- writes (docs/security/roles.md, rows 25 and 26). The app downloads these
-- tables and keeps them offline (NFR6), so every row has updated_at.

create type public.safe_point_type as enum ('crisis_centre', 'shelter', 'support_centre');
create type public.guide_situation as enum (
  'abuser_nearby', 'locked_in', 'child_nearby', 'threatened', 'leave_unnoticed');
create type public.resource_type as enum ('podcast', 'book', 'article');
create type public.content_language as enum ('ru', 'kk', 'en');

-- 1. Help points (FR9). source and verified_at show where the data came from
-- and when it was last checked. Coordinates of the point, not of users.
create table public.safe_points (
  id uuid primary key default gen_random_uuid(),
  type public.safe_point_type not null,
  name text not null check (char_length(name) between 1 and 200),
  address text not null check (char_length(address) between 1 and 300),
  phone text not null check (char_length(phone) between 3 and 50),
  hours text not null check (char_length(hours) between 1 and 200),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  source text not null check (char_length(source) between 1 and 300),
  verified_at date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Guides for five situations (FR10): 3 to 7 non-empty steps. A guide is
-- checked before it is published.
create table public.guides (
  id uuid primary key default gen_random_uuid(),
  situation public.guide_situation not null,
  language public.content_language not null default 'ru',
  steps text[] not null
    check (cardinality(steps) between 3 and 7 and array_position(steps, '') is null),
  source text not null check (char_length(source) between 1 and 300),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (situation, language)
);

-- 3. Resources (FR11): podcasts, books and articles with a link to the source.
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  type public.resource_type not null,
  title text not null check (char_length(title) between 1 and 200),
  description text not null check (char_length(description) between 1 and 1000),
  url text not null check (url ~ '^https?://' and char_length(url) <= 500),
  language public.content_language not null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. updated_at follows every change.
create function private.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger safe_points_updated_at before update on public.safe_points
  for each row execute function private.set_updated_at();
create trigger guides_updated_at before update on public.guides
  for each row execute function private.set_updated_at();
create trigger resources_updated_at before update on public.resources
  for each row execute function private.set_updated_at();

-- 5. RLS: everyone signed in reads published rows; the admin reads all rows
-- and is the only one who writes.
alter table public.safe_points enable row level security;
alter table public.guides enable row level security;
alter table public.resources enable row level security;

create policy safe_points_select on public.safe_points for select to authenticated
  using (is_active or (select private.is_admin()));
create policy guides_select on public.guides for select to authenticated
  using (is_published or (select private.is_admin()));
create policy resources_select on public.resources for select to authenticated
  using (is_published or (select private.is_admin()));

create policy safe_points_insert_admin on public.safe_points for insert to authenticated
  with check ((select private.is_admin()));
create policy safe_points_update_admin on public.safe_points for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy safe_points_delete_admin on public.safe_points for delete to authenticated
  using ((select private.is_admin()));

create policy guides_insert_admin on public.guides for insert to authenticated
  with check ((select private.is_admin()));
create policy guides_update_admin on public.guides for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy guides_delete_admin on public.guides for delete to authenticated
  using ((select private.is_admin()));

create policy resources_insert_admin on public.resources for insert to authenticated
  with check ((select private.is_admin()));
create policy resources_update_admin on public.resources for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy resources_delete_admin on public.resources for delete to authenticated
  using ((select private.is_admin()));

-- 6. Grants (see table_grants): anon nothing; RLS decides the rows.
revoke all on public.safe_points, public.guides, public.resources from anon;
revoke truncate, references, trigger on public.safe_points, public.guides,
  public.resources from authenticated;
grant select, insert, update, delete on public.safe_points, public.guides,
  public.resources to authenticated, service_role;
revoke all on function private.set_updated_at() from public, anon, authenticated;
