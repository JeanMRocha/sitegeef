begin;

create or replace function public.library_report_acquisitions_summary(
  p_data_inicio date default null,
  p_data_fim date default null
)
returns table (
  status text,
  pedidos bigint,
  itens bigint,
  quantidade_solicitada bigint,
  quantidade_recebida bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_consultar') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_data_inicio is not null and p_data_fim is not null and p_data_inicio > p_data_fim then
    raise exception 'Período do relatório inválido.' using errcode = '22023';
  end if;

  return query
  select pedido.status,
    count(distinct pedido.id)::bigint,
    count(item.id)::bigint,
    coalesce(sum(item.quantidade_solicitada), 0)::bigint,
    coalesce(sum(item.quantidade_recebida), 0)::bigint
  from public.biblioteca_pedidos_aquisicao pedido
  left join public.biblioteca_itens_pedido_aquisicao item on item.pedido_id = pedido.id
  where (p_data_inicio is null or pedido.criado_em::date >= p_data_inicio)
    and (p_data_fim is null or pedido.criado_em::date <= p_data_fim)
  group by pedido.status
  order by pedido.status;
end;
$$;

revoke all on function public.library_report_acquisitions_summary(date, date) from public, anon;
grant execute on function public.library_report_acquisitions_summary(date, date) to authenticated;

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
        and jsonb_array_length(filtros->'datasets') between 1 and 10
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias", "associacao", "financeiro", "inventario", "seriados", "aquisicoes"]'::jsonb)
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
