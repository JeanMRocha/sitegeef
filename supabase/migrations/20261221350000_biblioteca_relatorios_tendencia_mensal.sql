begin;

create or replace function public.library_report_monthly_trend(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (mes date, emprestimos bigint, devolucoes bigint)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_referencia date := coalesce(p_data_fim, p_data_inicio, current_date);
  v_inicio date;
  v_fim date;
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then
    raise exception 'Período de tendência inválido.' using errcode = '22023';
  end if;

  v_inicio := case
    when p_data_inicio is not null then date_trunc('month', p_data_inicio)::date
    else (date_trunc('month', v_referencia) - interval '11 months')::date
  end;
  v_fim := case
    when p_data_fim is not null then date_trunc('month', p_data_fim)::date
    else (date_trunc('month', v_inicio) + interval '11 months')::date
  end;
  if v_fim > (date_trunc('month', v_inicio) + interval '59 months')::date then
    raise exception 'O período de tendência não pode exceder 60 meses.' using errcode = '22023';
  end if;

  return query
  with meses as (
    select generate_series(v_inicio, v_fim, interval '1 month')::date as mes
  ), retiradas as (
    select date_trunc('month', emprestimo.data_retirada)::date as mes, count(*)::bigint as total
    from public.emprestimos emprestimo
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where emprestimo.data_retirada >= v_inicio
      and emprestimo.data_retirada < (v_fim + interval '1 month')::date
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and (p_subject_id is null or livro.assunto_principal_id = p_subject_id)
    group by 1
  ), devolucoes as (
    select date_trunc('month', emprestimo.data_devolucao)::date as mes, count(*)::bigint as total
    from public.emprestimos emprestimo
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where emprestimo.data_devolucao >= v_inicio
      and emprestimo.data_devolucao < (v_fim + interval '1 month')::date
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and (p_subject_id is null or livro.assunto_principal_id = p_subject_id)
    group by 1
  )
  select calendario.mes, coalesce(retiradas.total, 0), coalesce(devolucoes.total, 0)
  from meses calendario
  left join retiradas on retiradas.mes = calendario.mes
  left join devolucoes on devolucoes.mes = calendario.mes
  order by calendario.mes;
end;
$$;

revoke all on function public.library_report_monthly_trend(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_monthly_trend(date, date, uuid, uuid) to authenticated;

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
        and jsonb_array_length(filtros->'datasets') between 1 and 5
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias"]'::jsonb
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
