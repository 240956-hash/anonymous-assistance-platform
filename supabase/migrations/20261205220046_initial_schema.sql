-- AAP-39: initial schema.
-- Creates the core tables from the data model in the specification and
-- enables Row Level Security on all of them. No policies are created here:
-- until AAP-40 adds them, every table is closed to the anon and
-- authenticated roles. Access rules: docs/security/roles.md.

create type public.request_category as enum ('legal', 'psych');
create type public.request_status as enum ('new', 'in_progress', 'answered', 'closed');
create type public.specialist_role as enum ('psychologist', 'lawyer');
create type public.author_role as enum ('user', 'specialist');

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  public_id text not null unique,
  recovery_hash text not null,
  created_at timestamptz not null default now()
);

create table public.specialists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role public.specialist_role not null,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  category public.request_category not null,
  text text not null check (char_length(text) between 1 and 5000),
  status public.request_status not null default 'new',
  specialist_id uuid references public.specialists (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  author_id uuid not null,
  author_role public.author_role not null,
  text text not null check (char_length(text) between 1 and 5000),
  created_at timestamptz not null default now()
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  operation text not null,
  object_id uuid,
  created_at timestamptz not null default now()
);

create index requests_user_id_idx on public.requests (user_id);
create index requests_specialist_id_idx on public.requests (specialist_id);
create index messages_request_id_idx on public.messages (request_id);

alter table public.users enable row level security;
alter table public.specialists enable row level security;
alter table public.requests enable row level security;
alter table public.messages enable row level security;
alter table public.audit_events enable row level security;
