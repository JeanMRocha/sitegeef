begin;

create or replace function public.library_report_breakdown(
  p_dimension text,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (label text, obras bigint, exemplares bigint)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_dimension is null or p_dimension not in ('assunto', 'tipo_material', 'colecao', 'idioma', 'serie', 'classificacao', 'localizacao', 'situacao') then
    raise exception 'Dimensão de relatório inválida.' using errcode = '22023';
  end if;
  return query
  select coalesce(case p_dimension
      when 'assunto' then coalesce(nullif(btrim(assunto.nome), ''), nullif(btrim(livro.categoria), ''))
      when 'tipo_material' then nullif(btrim(livro.tipo_material), '')
      when 'colecao' then nullif(btrim(livro.colecao), '')
      when 'idioma' then nullif(btrim(livro.idioma), '')
      when 'serie' then nullif(btrim(livro.serie), '')
      when 'classificacao' then nullif(btrim(livro.classificacao), '')
      when 'localizacao' then coalesce(nullif(btrim(exemplar.localizacao), ''), '(Sem localização)')
      when 'situacao' then coalesce(nullif(btrim(exemplar.situacao), ''), '(Sem situação)')
    end, '(Não informado)') as label,
    count(distinct obra.id)::bigint as obras,
    count(distinct exemplar.id)::bigint as exemplares
  from public.obras obra
  join public.catalogo_livros livro on livro.id = obra.livro_id
  left join public.catalogo_livro_assuntos rel on rel.livro_id = livro.id
  left join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id and assunto.ativo
  left join public.exemplares exemplar on exemplar.obra_id = obra.id
  where obra.ativo is true and livro.ativo is true
    and (p_location_id is null or exemplar.localizacao_id = p_location_id)
    and public.biblioteca_livro_tem_assunto(livro.id, p_subject_id)
    and (p_dimension not in ('localizacao', 'situacao') or exemplar.id is not null)
  group by 1 order by exemplares desc, obras desc, label;
end;
$$;
revoke all on function public.library_report_breakdown(text, uuid, uuid) from public, anon;
grant execute on function public.library_report_breakdown(text, uuid, uuid) to authenticated;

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
        and jsonb_array_length(filtros->'datasets') between 1 and 7
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias", "associacao", "financeiro"]'::jsonb)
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
