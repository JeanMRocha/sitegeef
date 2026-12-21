begin;

create table public.catalogo_identificadores (
  id uuid primary key default gen_random_uuid(),
  livro_id uuid not null references public.catalogo_livros(id) on delete cascade,
  tipo text not null check (tipo in ('isbn', 'issn', 'doi', 'oclc', 'codigo_barras', 'outro')),
  valor text not null check (char_length(btrim(valor)) between 2 and 200),
  valor_normalizado text generated always as (
    lower(regexp_replace(btrim(valor), '[^[:alnum:]]', '', 'g'))
  ) stored,
  observacao text check (observacao is null or char_length(observacao) <= 300),
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  constraint catalogo_identificadores_valor_normalizado_check check (valor_normalizado <> '')
);

create unique index catalogo_identificadores_tipo_valor_unique
  on public.catalogo_identificadores (tipo, valor_normalizado);
create index catalogo_identificadores_livro_idx
  on public.catalogo_identificadores (livro_id, tipo);
create index catalogo_identificadores_valor_trgm_idx
  on public.catalogo_identificadores using gin (valor extensions.gin_trgm_ops);

alter table public.catalogo_identificadores enable row level security;
revoke all on public.catalogo_identificadores from anon, authenticated;
grant select on public.catalogo_identificadores to anon, authenticated;
grant insert, update, delete on public.catalogo_identificadores to authenticated;

drop policy if exists catalogo_identificadores_public_select on public.catalogo_identificadores;
create policy catalogo_identificadores_public_select
  on public.catalogo_identificadores for select to anon, authenticated
  using (exists (
    select 1 from public.catalogo_livros livro
    where livro.id = catalogo_identificadores.livro_id and livro.ativo is true
  ));
drop policy if exists catalogo_identificadores_library_select on public.catalogo_identificadores;
create policy catalogo_identificadores_library_select
  on public.catalogo_identificadores for select to authenticated
  using (public.can_access_library_module('biblioteca'));
drop policy if exists catalogo_identificadores_library_write on public.catalogo_identificadores;
create policy catalogo_identificadores_library_write
  on public.catalogo_identificadores for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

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
      or exists (
        select 1 from public.catalogo_identificadores identificador
        where identificador.livro_id = livro.id
          and identificador.valor ilike term.pattern escape E'\\'
      )
    );
$$;

commit;
