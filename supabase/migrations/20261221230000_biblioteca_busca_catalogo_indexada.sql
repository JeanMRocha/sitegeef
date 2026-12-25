begin;

create extension if not exists pg_trgm with schema extensions;

create index if not exists catalogo_livros_titulo_trgm_idx
  on public.catalogo_livros using gin (titulo extensions.gin_trgm_ops);
create index if not exists catalogo_livros_autor_trgm_idx
  on public.catalogo_livros using gin (autor extensions.gin_trgm_ops);
create index if not exists catalogo_livros_editora_trgm_idx
  on public.catalogo_livros using gin (editora extensions.gin_trgm_ops);
create index if not exists catalogo_livros_categoria_trgm_idx
  on public.catalogo_livros using gin (categoria extensions.gin_trgm_ops);
create index if not exists catalogo_livros_isbn_trgm_idx
  on public.catalogo_livros using gin (isbn extensions.gin_trgm_ops);

create or replace function public.biblioteca_buscar_catalogo_publico(p_busca text)
returns setof uuid
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with term as (
    select '%' || replace(replace(replace(left(btrim(coalesce(p_busca, '')), 120), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as pattern
  )
  select livro.id
  from public.catalogo_livros livro
  cross join term
  where livro.ativo is true
    and (
      livro.titulo ilike term.pattern escape E'\\'
      or livro.autor ilike term.pattern escape E'\\'
      or livro.editora ilike term.pattern escape E'\\'
      or livro.categoria ilike term.pattern escape E'\\'
      or livro.isbn ilike term.pattern escape E'\\'
    );
$$;

revoke all on function public.biblioteca_buscar_catalogo_publico(text) from public;
grant execute on function public.biblioteca_buscar_catalogo_publico(text) to anon, authenticated, service_role;

commit;
