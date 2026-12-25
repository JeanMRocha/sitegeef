\set ON_ERROR_STOP on
begin;

select id::text as presidente_user_id from auth.users where email = 'qa-presidente@geef.local' \gset
select id::text as tarefeiro_user_id from auth.users where email = 'qa-tarefeiro@geef.local' \gset
select pessoa_id::text as tarefeiro_pessoa_id from public.usuarios_sistema where id = :'tarefeiro_user_id'::uuid \gset
select id::text as qa_funcao_id from public.funcoes order by nome limit 1 \gset

-- Define data de nascimento sintética para testar aniversariantes (revertido no rollback)
update public.pessoas set data_nascimento = '1990-12-15'::date where id = :'tarefeiro_pessoa_id'::uuid;

-- Publicação publicada vs rascunho
insert into public.publicacoes (titulo, tipo, conteudo, status, publicado_em)
values
  ('Notícia Publicada QA', 'noticia', 'Conteúdo público QA', 'publicado', now()),
  ('Rascunho Privado QA', 'noticia', 'Não deve aparecer para anon', 'rascunho', null);

-- 1) Trigger de auditoria em tarefeiro_funcoes (INSERT -> UPDATE -> imutabilidade do log)
insert into public.tarefeiro_funcoes (pessoa_id, funcao_id, habilitado, desde, observacao)
values (:'tarefeiro_pessoa_id'::uuid, :'qa_funcao_id'::uuid, true, current_date, 'Ativação inicial QA')
on conflict (pessoa_id, funcao_id) do update set habilitado = true, observacao = 'Ativação inicial QA';

update public.tarefeiro_funcoes
set habilitado = false, observacao = 'Pausa temporária QA'
where pessoa_id = :'tarefeiro_pessoa_id'::uuid and funcao_id = :'qa_funcao_id'::uuid;

select set_config('qa.tarefeiro_pessoa_id', :'tarefeiro_pessoa_id', true);

do $$
declare v_count integer; v_blocked boolean := false;
begin
  select count(*) into v_count from public.tarefeiro_funcao_historico
  where pessoa_id = current_setting('qa.tarefeiro_pessoa_id')::uuid;
  if v_count < 2 then
    raise exception 'Esperado ao menos 2 eventos auditados de função, encontrado %', v_count;
  end if;
  begin
    delete from public.tarefeiro_funcao_historico
    where pessoa_id = current_setting('qa.tarefeiro_pessoa_id')::uuid;
  exception when raise_exception then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Histórico de funções permitiu exclusão'; end if;
end;
$$;

-- 2) Presidente consulta aniversariantes de dezembro e encontra pessoa sintética
set local role authenticated;
select set_config('request.jwt.claim.sub', :'presidente_user_id', true);
do $$
begin
  if not exists (
    select 1 from public.pessoas_aniversariantes_mes(12)
    where pessoa_id = current_setting('qa.tarefeiro_pessoa_id')::uuid and dia = 15 and mes = 12
  ) then
    raise exception 'Aniversariantes do mês não retornou o registro esperado';
  end if;
end;
$$;
reset role;

-- 3) Tarefeiro bloqueado na RPC de aniversariantes
set local role authenticated;
select set_config('request.jwt.claim.sub', :'tarefeiro_user_id', true);
do $$
declare v_denied boolean := false;
begin
  begin
    perform * from public.pessoas_aniversariantes_mes(12);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Tarefeiro conseguiu consultar aniversariantes'; end if;
end;
$$;
reset role;

-- 4) anon vê notícia publicada mas NÃO vê rascunho nem executa aniversariantes
set local role anon;
do $$
declare v_denied boolean := false;
begin
  if not exists (select 1 from public.publicacoes where titulo = 'Notícia Publicada QA') then
    raise exception 'anon não conseguiu ler notícia publicada';
  end if;
  if exists (select 1 from public.publicacoes where titulo = 'Rascunho Privado QA') then
    raise exception 'anon conseguiu ler rascunho privado';
  end if;
  begin
    perform * from public.pessoas_aniversariantes_mes(12);
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'anon executou pessoas_aniversariantes_mes'; end if;
end;
$$;
reset role;

rollback;
\echo 'Histórico auditado de funções, aniversariantes minimizados e notícias públicas validados.'
