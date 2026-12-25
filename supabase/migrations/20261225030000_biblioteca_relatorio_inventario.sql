begin;

create or replace function public.library_report_inventory_summary(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (
  estado text,
  sessoes bigint,
  exemplares_esperados bigint,
  localizados bigint,
  nao_localizados bigint,
  extras bigint,
  pendentes bigint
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
  select
    inventario.estado,
    count(*)::bigint,
    coalesce(sum(inventario.total_snapshot), 0)::bigint,
    coalesce(sum(itens.localizados), 0)::bigint,
    coalesce(sum(itens.nao_localizados), 0)::bigint,
    coalesce(sum(itens.extras), 0)::bigint,
    coalesce(sum(itens.pendentes), 0)::bigint
  from public.biblioteca_inventarios inventario
  left join lateral (
    select
      count(*) filter (where item.resultado = 'localizado')::bigint as localizados,
      count(*) filter (where item.resultado = 'nao_localizado')::bigint as nao_localizados,
      count(*) filter (where item.resultado = 'extra')::bigint as extras,
      count(*) filter (where item.resultado = 'pendente')::bigint as pendentes
    from public.biblioteca_inventario_itens item
    where item.inventario_id = inventario.id
  ) itens on true
  where (p_data_inicio is null or inventario.iniciado_em::date >= p_data_inicio)
    and (p_data_fim is null or inventario.iniciado_em::date <= p_data_fim)
    and (p_location_id is null or inventario.localizacao_id = p_location_id)
    and (p_subject_id is null or inventario.assunto_id = p_subject_id)
  group by inventario.estado
  order by inventario.estado;
end;
$$;

revoke all on function public.library_report_inventory_summary(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_inventory_summary(date, date, uuid, uuid) to authenticated;

alter table public.biblioteca_relatorios_salvos
  drop constraint if exists biblioteca_relatorios_salvos_filtros_check;
alter table public.biblioteca_relatorios_salvos
  add constraint biblioteca_relatorios_salvos_filtros_check check (
    jsonb_typeof(filtros) = 'object'
    and filtros - array['from', 'to', 'locationId', 'subjectId', 'datasets', 'metrics', 'formulas', 'breakdown']::text[] = '{}'::jsonb
    and (
      not (filtros ? 'breakdown')
      or (jsonb_typeof(filtros->'breakdown') = 'string'
        and filtros->>'breakdown' in ('assunto', 'tipo_material', 'colecao', 'idioma', 'serie', 'classificacao', 'localizacao', 'situacao'))
    )
    and (
      not (filtros ? 'datasets')
      or (jsonb_typeof(filtros->'datasets') = 'array'
        and jsonb_array_length(filtros->'datasets') between 1 and 8
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias", "associacao", "financeiro", "inventario"]'::jsonb)
    )
    and (
      not (filtros ? 'metrics')
      or (jsonb_typeof(filtros->'metrics') = 'array'
        and jsonb_array_length(filtros->'metrics') between 0 and 14
        and (filtros->'metrics') <@ '["obrasAtivas", "exemplaresTotal", "exemplaresDisponiveis", "exemplaresEmprestados", "exemplaresReservados", "exemplaresDanificadosOuPerdidos", "emprestimosAbertosCount", "emprestimosAtrasadosCount", "reservasAguardando", "associadosAtivos", "multasPendentes", "disponibilidadePercentual", "reservasPercentual", "atrasoPercentual"]'::jsonb)
    )
    and (not (filtros ? 'formulas') or public.biblioteca_report_formulas_valid(filtros->'formulas'))
  );

commit;
