\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as finance_user_id from auth.users where email = 'fixture-financeiro@geef.local' \gset
select gen_random_uuid()::text as partner_id \gset
select gen_random_uuid()::text as request_id \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.partner_id', public.biblioteca_interbibliotecas_criar_instituicao(
  'Instituição QA Interbibliotecas', 'IQI', 'biblioteca@example.org', null, 'Parceiro sintético de QA'
)::text, true);
select set_config('qa.request_id', public.biblioteca_interbibliotecas_criar_solicitacao(
  current_setting('qa.partner_id')::uuid, 'saida', 'Livro de referência QA', 'Autoria sintética',
  '9780000000000', null, null, null, current_date + 30, 'Solicitação sintética para teste'
)::text, true);

do $$
begin
  if not has_table_privilege('authenticated', 'public.biblioteca_solicitacoes_interbibliotecas', 'SELECT')
    or has_table_privilege('authenticated', 'public.biblioteca_solicitacoes_interbibliotecas', 'INSERT')
    or has_table_privilege('authenticated', 'public.biblioteca_solicitacoes_interbibliotecas', 'UPDATE') then
    raise exception 'O acesso direto às solicitações não está limitado a leitura.';
  end if;
  if has_function_privilege('anon', 'public.biblioteca_interbibliotecas_criar_instituicao(text,text,text,text,text)', 'EXECUTE') then
    raise exception 'Anônimo recebeu acesso ao cadastro de instituições.';
  end if;
end;
$$;

select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'em_analise');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'aprovada');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'em_transito');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'recebida');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'devolvida');

do $$
begin
  if (select status from public.biblioteca_solicitacoes_interbibliotecas where id = current_setting('qa.request_id')::uuid) <> 'devolvida' then
    raise exception 'A solicitação não chegou ao estado devolvida.';
  end if;
  if (select count(*) from public.biblioteca_interbibliotecas_eventos where solicitacao_id = current_setting('qa.request_id')::uuid) <> 6 then
    raise exception 'A trilha de estados não preservou a criação e as transições.';
  end if;
  if not exists (select 1 from public.biblioteca_interbibliotecas_eventos where solicitacao_id = current_setting('qa.request_id')::uuid and status_anterior = 'recebida' and status_novo = 'devolvida') then
    raise exception 'A auditoria não registrou o estado anterior e o novo.';
  end if;
  begin
    perform public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'aprovada');
    raise exception 'Uma solicitação terminal aceitou nova transição.';
  exception when check_violation then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', :'finance_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'finance_user_id' || '","app_metadata":{"pode_financeiro":true}}', true);
do $$
begin
  begin
    perform public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'cancelada');
    raise exception 'Perfil Financeiro alterou uma solicitação da Biblioteca.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
\echo 'Interbibliotecas: RLS, RBAC, fluxo permitido, transição terminal e auditoria aprovados.'
