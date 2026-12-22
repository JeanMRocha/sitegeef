begin;

create or replace function public.library_reader_list_own_associations()
returns table (
  nome text,
  status text,
  inicio_em date,
  fim_em date,
  tipo_associacao_nome text,
  codigo_cartao text,
  circulacao_bloqueada boolean
)
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select pessoa.nome,
    associacao.status,
    associacao.inicio_em,
    associacao.fim_em,
    tipo.nome,
    associacao.codigo_cartao,
    coalesce(associacao.circulacao_bloqueada, false)
  from public.usuarios_sistema usuario
  join public.pessoas pessoa on pessoa.id = usuario.pessoa_id
  join public.biblioteca_associacoes associacao on associacao.pessoa_id = usuario.pessoa_id
  left join public.biblioteca_tipos_associacao tipo on tipo.id = associacao.tipo_associacao_id
  where usuario.id = auth.uid()
  order by (associacao.status = 'ativo') desc, associacao.inicio_em desc, associacao.criado_em desc;
$$;

revoke all on function public.library_reader_list_own_associations() from public, anon;
grant execute on function public.library_reader_list_own_associations() to authenticated;

comment on function public.library_reader_list_own_associations() is
  'Lista somente associações da Biblioteca vinculadas à pessoa da sessão autenticada, para o portal privado do leitor.';

commit;
