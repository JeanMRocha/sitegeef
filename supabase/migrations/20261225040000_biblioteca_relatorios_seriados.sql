begin;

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
        and jsonb_array_length(filtros->'datasets') between 1 and 9
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias", "associacao", "financeiro", "inventario", "seriados"]'::jsonb)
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
