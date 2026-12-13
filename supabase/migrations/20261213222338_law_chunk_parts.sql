-- AAP-45: long articles are stored in parts. The embedding model reads only
-- about 512 tokens, so the end of a long article was never seen by the
-- search. Each part keeps the article's law, number and title; the search
-- returns each article once, with its best matching part.

alter table public.law_chunks
  add column part smallint not null default 1 check (part between 1 and 100);

alter table public.law_chunks drop constraint law_chunks_law_name_article_key;
alter table public.law_chunks
  add constraint law_chunks_law_name_article_part_key unique (law_name, article, part);

-- Nearest articles to a question vector, most similar first, one row per
-- article (its best part). The inner query uses the vector index; it takes
-- four times as many parts as asked, so that after keeping one part per
-- article there are still enough articles.
create or replace function public.match_law_chunks(query_embedding extensions.vector(384), match_count int default 5)
returns table (law_name text, article text, title text, text text, law_url text,
               edition_date date, similarity double precision)
language sql stable set search_path = ''
as $$
  select b.law_name, b.article, b.title, b.text, b.law_url, b.edition_date, b.similarity
  from (
    select distinct on (n.law_name, n.article)
           n.law_name, n.article, n.title, n.text, n.law_url, n.edition_date, n.similarity
    from (
      select c.law_name, c.article, c.title, c.text, c.law_url, c.edition_date,
             1 - (c.embedding operator(extensions.<=>) query_embedding) as similarity
      from public.law_chunks c
      order by c.embedding operator(extensions.<=>) query_embedding
      limit least(greatest(match_count, 1), 20) * 4
    ) n
    order by n.law_name, n.article, n.similarity desc
  ) b
  order by b.similarity desc
  limit least(greatest(match_count, 1), 20)
$$;
revoke all on function public.match_law_chunks(extensions.vector, int) from public, anon, authenticated;
grant execute on function public.match_law_chunks(extensions.vector, int) to service_role;
