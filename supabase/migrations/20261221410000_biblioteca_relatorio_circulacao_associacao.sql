begin;

create or replace function public.library_report_association_breakdown(
  p_data_inicio date default null,
  p_data_fim date default null,
  p_location_id uuid default null,
  p_subject_id uuid default null
)
returns table (
  grupo text,
  emprestimos bigint,
  pessoas bigint,
  devolvidos bigint,
  em_aberto bigint,
  atrasados bigint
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
  with circulacao as (
    select
      emprestimo.pessoa_id,
      emprestimo.status,
      emprestimo.prazo_devolucao,
      exists (
        select 1
        from public.biblioteca_associacoes associacao
        where associacao.pessoa_id = emprestimo.pessoa_id
          and associacao.inicio_em <= emprestimo.data_retirada
          and (associacao.fim_em is null or associacao.fim_em >= emprestimo.data_retirada)
      ) as associado_na_retirada
    from public.emprestimos emprestimo
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    join public.obras obra on obra.id = exemplar.obra_id
    join public.catalogo_livros livro on livro.id = obra.livro_id
    where (p_data_inicio is null or emprestimo.data_retirada >= p_data_inicio)
      and (p_data_fim is null or emprestimo.data_retirada <= p_data_fim)
      and (p_location_id is null or exemplar.localizacao_id = p_location_id)
      and (p_subject_id is null or livro.assunto_principal_id = p_subject_id)
  ), grupos as (
    select * from (values (true, 'Dentro da vigência cadastrada'), (false, 'Fora da vigência cadastrada')) as grupo(associado_na_retirada, label)
  )
  select
    grupos.label,
    count(circulacao.pessoa_id)::bigint,
    count(distinct circulacao.pessoa_id)::bigint,
    count(*) filter (where circulacao.status = 'devolvido')::bigint,
    count(*) filter (where circulacao.status = 'em_aberto')::bigint,
    count(*) filter (where circulacao.status = 'em_aberto' and circulacao.prazo_devolucao < current_date)::bigint
  from grupos
  left join circulacao on circulacao.associado_na_retirada = grupos.associado_na_retirada
  group by grupos.label
  order by grupos.label desc;
end;
$$;

revoke all on function public.library_report_association_breakdown(date, date, uuid, uuid) from public, anon;
grant execute on function public.library_report_association_breakdown(date, date, uuid, uuid) to authenticated;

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
        and jsonb_array_length(filtros->'datasets') between 1 and 6
        and (filtros->'datasets') <@ '["acervo", "gerais", "atrasados", "abertos", "tendencias", "associacao"]'::jsonb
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
