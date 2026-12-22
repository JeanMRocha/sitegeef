\set ON_ERROR_STOP on
begin;

select id::text as biblioteca_user_id from auth.users where email = 'fixture-biblioteca@geef.local' \gset
select id::text as finance_user_id from auth.users where email = 'fixture-financeiro@geef.local' \gset
select gen_random_uuid()::text as partner_id \gset
select gen_random_uuid()::text as request_id \gset
select exemplar.id::text as qa_exemplar_id, exemplar.obra_id::text as qa_obra_id
from public.exemplares exemplar
join public.obras obra on obra.id = exemplar.obra_id
where exemplar.situacao = 'disponivel' and obra.ativo
  and not exists (select 1 from public.emprestimos loan where loan.exemplar_id = exemplar.id and loan.status = 'em_aberto')
  and not exists (select 1 from public.reservas reservation where reservation.obra_id = exemplar.obra_id and reservation.status in ('aguardando', 'confirmado'))
order by exemplar.codigo limit 1 \gset
select pessoa.id::text as qa_person_id
from public.pessoas pessoa
where pessoa.status = 'ativo'
  and not exists (select 1 from public.emprestimos emprestimo where emprestimo.pessoa_id = pessoa.id and emprestimo.status = 'em_aberto')
  and (not coalesce((select exige_associacao_ativa from public.biblioteca_configuracoes where id is true), false)
    or exists (select 1 from public.biblioteca_associacoes associacao where associacao.pessoa_id = pessoa.id and associacao.status = 'ativo'
      and (associacao.inicio_em is null or associacao.inicio_em <= current_date)
      and (associacao.fim_em is null or associacao.fim_em >= current_date)))
order by pessoa.nome limit 1 \gset

set local role authenticated;
select set_config('request.jwt.claim.sub', :'biblioteca_user_id', true);
select set_config('request.jwt.claims', '{"sub":"' || :'biblioteca_user_id' || '","app_metadata":{"pode_biblioteca":true}}', true);
select set_config('qa.exemplar_id', :'qa_exemplar_id', true);
select set_config('qa.obra_id', :'qa_obra_id', true);
select set_config('qa.person_id', :'qa_person_id', true);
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
  if not has_table_privilege('authenticated', 'public.biblioteca_interbibliotecas_copias', 'SELECT')
    or has_table_privilege('authenticated', 'public.biblioteca_interbibliotecas_copias', 'INSERT')
    or has_table_privilege('authenticated', 'public.biblioteca_interbibliotecas_copias', 'UPDATE') then
    raise exception 'A tabela de cópias temporárias permite escrita direta.';
  end if;
end;
$$;

select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'em_analise');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'aprovada');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'em_transito');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'recebida');
select set_config('qa.temporary_copy_id', (select exemplar_id::text from public.biblioteca_interbibliotecas_copias where solicitacao_id = current_setting('qa.request_id')::uuid), true);
select set_config('qa.inventory_id', public.biblioteca_inventario_iniciar('Inventário temporário interbibliotecas QA')::text, true);
select set_config('qa.reborrow_request_id', public.biblioteca_interbibliotecas_criar_solicitacao(
  current_setting('qa.partner_id')::uuid, 'entrada', 'Tentativa de reemprestar cópia parceira', null, null,
  null, null, current_setting('qa.temporary_copy_id')::uuid, current_date + 30, null
)::text, true);
do $$
begin
  if exists (select 1 from public.biblioteca_inventario_itens where inventario_id = current_setting('qa.inventory_id')::uuid
    and exemplar_id = current_setting('qa.temporary_copy_id')::uuid) then
    raise exception 'A cópia pertencente à parceira entrou no inventário patrimonial GEEF.';
  end if;
  begin
    perform public.biblioteca_interbibliotecas_transicionar(current_setting('qa.reborrow_request_id')::uuid, 'aprovada');
    raise exception 'Uma cópia temporária de parceira foi emprestada a outra instituição.';
  exception when check_violation then null;
  end;
end;
$$;
select set_config('qa.temporary_loan_id', (public.library_create_loan(current_setting('qa.temporary_copy_id')::uuid, current_setting('qa.person_id')::uuid, current_date + 1, current_date)).id::text, true);
do $$
begin
  begin
    perform public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'devolvida');
    raise exception 'A cópia temporária foi devolvida à parceira com empréstimo local em aberto.';
  exception when check_violation then null;
  end;
  if (select status from public.biblioteca_solicitacoes_interbibliotecas where id = current_setting('qa.request_id')::uuid) <> 'recebida' then
    raise exception 'A transição negada alterou o estado da solicitação.';
  end if;
end;
$$;
select public.library_return_loan(current_setting('qa.temporary_loan_id')::uuid);
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'devolvida');

select set_config('qa.outgoing_request_id', public.biblioteca_interbibliotecas_criar_solicitacao(
  current_setting('qa.partner_id')::uuid, 'entrada', 'Livro GEEF reservado QA', 'Autoria sintética',
  '9780000000001', null, current_setting('qa.obra_id')::uuid, current_setting('qa.exemplar_id')::uuid,
  current_date + 30, 'Pedido recebido que controla custódia do exemplar'
)::text, true);
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.outgoing_request_id')::uuid, 'aprovada');

do $$
begin
  if (select status from public.biblioteca_solicitacoes_interbibliotecas where id = current_setting('qa.request_id')::uuid) <> 'devolvida' then
    raise exception 'A solicitação não chegou ao estado devolvida.';
  end if;
  if (select count(*) from public.biblioteca_interbibliotecas_eventos where solicitacao_id = current_setting('qa.request_id')::uuid) <> 8 then
    raise exception 'A trilha de estados não preservou a criação e as transições.';
  end if;
  if not exists (select 1 from public.biblioteca_interbibliotecas_eventos where solicitacao_id = current_setting('qa.request_id')::uuid and status_anterior = 'recebida' and status_novo = 'devolvida') then
    raise exception 'A auditoria não registrou o estado anterior e o novo.';
  end if;
  if not exists (select 1 from public.biblioteca_interbibliotecas_copias copia join public.exemplares exemplar on exemplar.id = copia.exemplar_id
    where copia.solicitacao_id = current_setting('qa.request_id')::uuid and copia.exemplar_id = current_setting('qa.temporary_copy_id')::uuid
      and copia.devolvido_em is not null and exemplar.situacao = 'interbiblioteca_devolvida') then
    raise exception 'A cópia recebida não foi rastreada nem retirada da circulação ao retornar à parceira.';
  end if;
  if not exists (select 1 from public.biblioteca_interbibliotecas_eventos where solicitacao_id = current_setting('qa.request_id')::uuid and acao = 'copia_temporaria_criada')
    or not exists (select 1 from public.biblioteca_interbibliotecas_eventos where solicitacao_id = current_setting('qa.request_id')::uuid and acao = 'copia_temporaria_devolvida') then
    raise exception 'A auditoria da cópia temporária está incompleta.';
  end if;
  if (select situacao from public.exemplares where id = current_setting('qa.exemplar_id')::uuid) <> 'interbiblioteca' then
    raise exception 'A aprovação não reservou o exemplar para empréstimo interbibliotecas.';
  end if;
  begin
    perform public.biblioteca_interbibliotecas_transicionar(current_setting('qa.request_id')::uuid, 'aprovada');
    raise exception 'Uma solicitação terminal aceitou nova transição.';
  exception when check_violation then null;
  end;
end;
$$;

do $$
begin
  begin
    perform public.library_create_loan(current_setting('qa.exemplar_id')::uuid, current_setting('qa.person_id')::uuid, current_date + 1, current_date);
    raise exception 'A circulação local emprestou exemplar em custódia interbibliotecas.';
  exception when check_violation then null;
  end;
end;
$$;

select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.outgoing_request_id')::uuid, 'em_transito');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.outgoing_request_id')::uuid, 'recebida');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.outgoing_request_id')::uuid, 'devolvida');
do $$
begin
  if (select situacao from public.exemplares where id = current_setting('qa.exemplar_id')::uuid) <> 'disponivel' then
    raise exception 'A devolução interbibliotecas não liberou o exemplar.';
  end if;
end;
$$;

select set_config('qa.cancel_request_id', public.biblioteca_interbibliotecas_criar_solicitacao(
  current_setting('qa.partner_id')::uuid, 'entrada', 'Livro GEEF cancelado QA', null, null,
  null, current_setting('qa.obra_id')::uuid, current_setting('qa.exemplar_id')::uuid,
  current_date + 30, null
)::text, true);
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.cancel_request_id')::uuid, 'aprovada');
select public.biblioteca_interbibliotecas_transicionar(current_setting('qa.cancel_request_id')::uuid, 'cancelada');
do $$
begin
  if (select situacao from public.exemplares where id = current_setting('qa.exemplar_id')::uuid) <> 'disponivel' then
    raise exception 'O cancelamento antes do envio não liberou o exemplar.';
  end if;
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
\echo 'Interbibliotecas: RLS/RBAC, estados, auditoria, custódia de saída, circulação local da cópia temporária e devolução segura aprovados.'
