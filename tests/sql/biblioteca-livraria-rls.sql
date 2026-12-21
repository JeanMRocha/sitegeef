\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as livraria_user_id from auth.users where email = 'fixture-livraria@geef.local' \gset
select id::text as leitura_user_id from auth.users where email = 'fixture-leitura@geef.local' \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not public.can_access_library_module('biblioteca') then
    raise exception 'fixture-biblioteca não recebeu acesso ao módulo';
  end if;
  if public.can_access_library_module('livraria') then
    raise exception 'biblioteca recebeu acesso indevido à livraria';
  end if;
end;
$$;

reset role;
insert into public.obras (titulo, ativo) values ('__qa_rls_biblioteca__', true);
insert into public.exemplares (obra_id, codigo, situacao)
select id, '__qa_rls_biblioteca__', 'emprestado'
from public.obras where titulo = '__qa_rls_biblioteca__';
insert into public.emprestimos (exemplar_id, pessoa_id, prazo_devolucao, status)
select exemplar.id, pessoa.id, current_date + 7, 'em_aberto'
from public.exemplares exemplar
cross join lateral (select id from public.pessoas limit 1) pessoa
where exemplar.codigo = '__qa_rls_biblioteca__';

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
do $$
begin
  if not exists (
    select 1 from public.emprestimos emprestimo
    join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id
    where exemplar.codigo = '__qa_rls_biblioteca__'
  ) then
    raise exception 'bibliotecário não consegue consultar empréstimos';
  end if;
  begin
    insert into public.produtos_livraria (titulo) values ('__qa_rls_biblioteca__');
    raise exception 'bibliotecário conseguiu gravar na livraria';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'livraria_user_id', true);
do $$
begin
  if not public.can_access_library_module('livraria') then
    raise exception 'fixture-livraria não recebeu acesso ao módulo';
  end if;
  insert into public.produtos_livraria (titulo) values ('__qa_rls_livraria__');
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'leitura_user_id', true);
do $$
begin
  if public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria') then
    raise exception 'fixture-leitura recebeu acesso de equipe';
  end if;
  if exists (select 1 from public.emprestimos) then
    raise exception 'fixture-leitura consultou empréstimos protegidos';
  end if;
  if exists (select 1 from public.produtos_livraria) then
    raise exception 'fixture-leitura consultou produtos internos';
  end if;
  begin
    insert into public.obras (titulo) values ('__qa_rls_leitura__');
    raise exception 'fixture-leitura conseguiu cadastrar uma obra';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

rollback;
\echo 'RLS de Biblioteca e Livraria aprovado; fixtures e dados de teste revertidos.'
