begin;

create or replace function public.biblioteca_exportar_associacoes_csv(
  p_busca text default null,
  p_limite integer default 1000,
  p_offset integer default 0
)
returns table (
  nome text,
  codigo_cartao text,
  tipo_associacao text,
  status text,
  circulacao_bloqueada boolean,
  inicio_em date,
  fim_em date
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_busca text := nullif(btrim(p_busca), '');
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária para exportar associados.';
  end if;
  if length(v_busca) > 120 then
    raise check_violation using message = 'A busca aceita até 120 caracteres.';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 1000 or p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise check_violation using message = 'Página de exportação inválida.';
  end if;

  return query
  select pessoa.nome,
    associacao.codigo_cartao,
    tipo.nome,
    associacao.status,
    associacao.circulacao_bloqueada,
    associacao.inicio_em,
    associacao.fim_em
  from public.biblioteca_associacoes associacao
  join public.pessoas pessoa on pessoa.id = associacao.pessoa_id
  left join public.biblioteca_tipos_associacao tipo on tipo.id = associacao.tipo_associacao_id
  where v_busca is null
    or pessoa.nome ilike '%' || v_busca || '%'
    or associacao.codigo_cartao ilike '%' || v_busca || '%'
  order by (associacao.status = 'ativo') desc, pessoa.nome, associacao.inicio_em desc, associacao.id
  limit p_limite offset p_offset;
end;
$$;

revoke all on function public.biblioteca_exportar_associacoes_csv(text, integer, integer) from public, anon;
grant execute on function public.biblioteca_exportar_associacoes_csv(text, integer, integer) to authenticated;

comment on function public.biblioteca_exportar_associacoes_csv(text, integer, integer) is
  'Exporta dados mínimos de associações em lotes de até mil linhas, apenas para operadores da Biblioteca.';

commit;
