begin;

create or replace function public.library_report_financial_summary(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (
  multas_geradas bigint,
  valor_multas_geradas numeric,
  multas_pendentes bigint,
  valor_multas_pendentes numeric,
  recebimentos bigint,
  valor_recebido numeric
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then
    raise exception 'Período do relatório inválido.' using errcode = '22023';
  end if;

  return query
  with multas_periodo as (
    select multa.id, multa.status, multa.valor_total, multa.criada_em::date as criada_em
    from public.biblioteca_multas multa
    join public.emprestimos emprestimo on emprestimo.id = multa.emprestimo_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_data_inicio is null or multa.criada_em::date >= p_data_inicio)
      and (p_data_fim is null or multa.criada_em::date <= p_data_fim)
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and (p_subject_id is null or livro.assunto_principal_id = p_subject_id)
  ), multas_escopo as (
    select multa.id
    from public.biblioteca_multas multa
    join public.emprestimos emprestimo on emprestimo.id = multa.emprestimo_id
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and (p_subject_id is null or livro.assunto_principal_id = p_subject_id)
  ), recebimentos_periodo as (
    select movimento.id, movimento.valor
    from public.movimentos_financeiros movimento
    join multas_escopo multa on multa.id = movimento.origem_id
    where movimento.origem_modulo = 'biblioteca'
      and movimento.origem_tipo = 'multa_biblioteca'
      and (p_data_inicio is null or movimento.data >= p_data_inicio)
      and (p_data_fim is null or movimento.data <= p_data_fim)
  )
  select
    count(multas_periodo.id)::bigint,
    coalesce(sum(multas_periodo.valor_total), 0)::numeric,
    count(multas_periodo.id) filter (where multas_periodo.status = 'pendente')::bigint,
    coalesce(sum(multas_periodo.valor_total) filter (where multas_periodo.status = 'pendente'), 0)::numeric,
    (select count(*)::bigint from recebimentos_periodo),
    (select coalesce(sum(recebimentos_periodo.valor), 0)::numeric from recebimentos_periodo)
  from multas_periodo;
end;
$$;

revoke all on function public.library_report_financial_summary(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_financial_summary(date, date, uuid, uuid) to authenticated;

alter table public.biblioteca_relatorios_salvos
  drop constraint if exists biblioteca_relatorios_salvos_filtros_check;
alter table public.biblioteca_relatorios_salvos
  add constraint biblioteca_relatorios_salvos_filtros_check check (
    jsonb_typeof(filtros) = 'object'
    and filtros - array['from', 'to', 'locationId', 'subjectId', 'datasets', 'metrics', 'formulas', 'breakdown']::text[] = '{}'::jsonb
    and (
      not (filtros ? 'datasets')
      or (
        jsonb_typeof(filtros->'datasets') = 'array'
        and jsonb_array_length(filtros->'datasets') between 1 and 7
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias", "associacao", "financeiro"]'::jsonb
      )
    )
    and (
      not (filtros ? 'metrics')
      or (
        jsonb_typeof(filtros->'metrics') = 'array'
        and jsonb_array_length(filtros->'metrics') between 0 and 14
        and (filtros->'metrics') <@ '["obrasAtivas", "exemplaresTotal", "exemplaresDisponiveis", "exemplaresEmprestados", "exemplaresReservados", "exemplaresDanificadosOuPerdidos", "emprestimosAbertosCount", "emprestimosAtrasadosCount", "reservasAguardando", "associadosAtivos", "multasPendentes", "disponibilidadePercentual", "reservasPercentual", "atrasoPercentual"]'::jsonb
      )
    )
    and (not (filtros ? 'formulas') or public.biblioteca_report_formulas_valid(filtros->'formulas'))
    and (
      not (filtros ? 'breakdown')
      or (
        jsonb_typeof(filtros->'breakdown') = 'string'
        and filtros->>'breakdown' in ('assunto', 'tipo_material', 'colecao', 'idioma', 'serie', 'localizacao', 'situacao')
      )
    )
  );

commit;
