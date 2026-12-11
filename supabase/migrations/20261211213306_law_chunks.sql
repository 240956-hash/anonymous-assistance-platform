-- AAP-45: law base for semantic search (FR7). One row per article of a
-- Kazakhstan law, with its vector from multilingual-e5-small (384 numbers),
-- computed locally by the ingest script in ai-service. Only the AI lawyer
-- service (service_role) reads and writes it (roles.md, row 27).

create extension if not exists vector with schema extensions;

create table public.law_chunks (
  id bigint generated always as identity primary key,
  law_name text not null check (char_length(law_name) between 1 and 300),
  law_url text not null check (law_url ~ '^https://adilet\.zan\.kz/'),
  edition_date date not null,
  article text not null check (char_length(article) between 1 and 20),
  title text check (char_length(title) <= 500),
  text text not null check (char_length(text) between 1 and 30000),
  content_hash text not null,
  embedding extensions.vector(384) not null,
  updated_at timestamptz not null default now(),
  -- Running the ingest script again updates rows instead of adding new ones.
  unique (law_name, article)
);

create index law_chunks_embedding_idx on public.law_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

alter table public.law_chunks enable row level security;
revoke all on public.law_chunks from anon, authenticated;
grant select, insert, update, delete on public.law_chunks to service_role;

-- Nearest articles to a question vector, most similar first.
create function public.match_law_chunks(query_embedding extensions.vector(384), match_count int default 5)
returns table (law_name text, article text, title text, text text, law_url text,
               edition_date date, similarity double precision)
language sql stable set search_path = ''
as $$
  select c.law_name, c.article, c.title, c.text, c.law_url, c.edition_date,
         1 - (c.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.law_chunks c
  order by c.embedding operator(extensions.<=>) query_embedding
  limit least(greatest(match_count, 1), 20)
$$;
revoke all on function public.match_law_chunks(extensions.vector, int) from public, anon, authenticated;
grant execute on function public.match_law_chunks(extensions.vector, int) to service_role;
