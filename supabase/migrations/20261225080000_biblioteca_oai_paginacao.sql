create or replace function public.library_oai_pmh_page(
  p_from date default null,
  p_until date default null,
  p_offset integer default 0,
  p_limit integer default 100
)
returns table (obra_id uuid, total_count bigint)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with eligible as materialized (
    select obra.id,
      coalesce((livro.atualizado_em at time zone 'UTC')::date, date '2000-01-01') as datestamp
    from public.obras obra
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where obra.ativo is true
      and livro.ativo is true
      and (p_from is null or coalesce((livro.atualizado_em at time zone 'UTC')::date, date '2000-01-01') >= p_from)
      and (p_until is null or coalesce((livro.atualizado_em at time zone 'UTC')::date, date '2000-01-01') <= p_until)
  ),
  page as (
    select eligible.id
    from eligible
    order by eligible.id
    offset greatest(0, least(coalesce(p_offset, 0), 2147483000))
    limit greatest(1, least(coalesce(p_limit, 100), 100))
  ),
  total as (
    select count(*)::bigint as amount from eligible
  )
  select page.id, total.amount
  from total
  left join page on true;
$$;

drop index if exists public.catalogo_livros_oai_visible_datestamp_idx;
create index if not exists catalogo_livros_oai_datestamp_idx
  on public.catalogo_livros ((coalesce((atualizado_em at time zone 'UTC')::date, date '2000-01-01')), id)
  where ativo is true;

create index if not exists obras_oai_active_catalog_idx
  on public.obras (livro_id, id)
  where ativo is true;

revoke all on function public.library_oai_pmh_page(date, date, integer, integer)
  from public, anon, authenticated;
grant execute on function public.library_oai_pmh_page(date, date, integer, integer)
  to service_role;

comment on function public.library_oai_pmh_page(date, date, integer, integer) is
  'Retorna página ordenada do catálogo ativo e contagem para OAI-PMH, inclusive obras ocultas do OPAC; somente service_role pode executar.';
