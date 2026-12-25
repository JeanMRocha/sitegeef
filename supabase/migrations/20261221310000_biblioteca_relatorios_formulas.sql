begin;

create or replace function public.biblioteca_report_formulas_valid(p_formulas jsonb)
returns boolean language plpgsql immutable
set search_path = pg_catalog
as $$
declare formula jsonb; v_expression text; v_metric text;
begin
  if jsonb_typeof(p_formulas) <> 'array' or jsonb_array_length(p_formulas) > 5 then return false; end if;
  for formula in select value from jsonb_array_elements(p_formulas) loop
    if jsonb_typeof(formula) <> 'object' then return false; end if;
    if (select count(*) from jsonb_object_keys(formula)) <> 2
      or not (formula ?& array['expressao', 'nome']::text[])
      or jsonb_typeof(formula->'nome') <> 'string'
      or char_length(btrim(formula->>'nome')) not between 2 and 50
      or jsonb_typeof(formula->'expressao') <> 'string'
      or char_length(btrim(formula->>'expressao')) not between 1 and 200
      or (formula->>'expressao') !~ '^[A-Za-z0-9()+*/. -]+$'
    then return false; end if;
    v_expression := formula->>'expressao';
    foreach v_metric in array array[
      'obrasAtivas', 'exemplaresTotal', 'exemplaresDisponiveis', 'exemplaresEmprestados',
      'exemplaresReservados', 'exemplaresDanificadosOuPerdidos', 'emprestimosAbertosCount',
      'emprestimosAtrasadosCount', 'reservasAguardando', 'associadosAtivos', 'multasPendentes',
      'disponibilidadePercentual', 'reservasPercentual', 'atrasoPercentual'
    ] loop
      v_expression := replace(v_expression, v_metric, '');
    end loop;
    v_expression := regexp_replace(v_expression, '[0-9]+([.][0-9]+)?|[()+*/ -]', '', 'g');
    if v_expression <> '' then return false; end if;
  end loop;
  return true;
end;
$$;

alter table public.biblioteca_relatorios_salvos
  drop constraint if exists biblioteca_relatorios_salvos_filtros_check;
alter table public.biblioteca_relatorios_salvos
  add constraint biblioteca_relatorios_salvos_filtros_check check (
    jsonb_typeof(filtros) = 'object'
    and filtros - array['from', 'to', 'locationId', 'subjectId', 'datasets', 'metrics', 'formulas']::text[] = '{}'::jsonb
    and (
      not (filtros ? 'datasets')
      or (
        jsonb_typeof(filtros->'datasets') = 'array'
        and jsonb_array_length(filtros->'datasets') between 1 and 4
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos"]'::jsonb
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
  );

commit;
