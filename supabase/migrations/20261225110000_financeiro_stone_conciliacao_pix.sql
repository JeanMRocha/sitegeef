begin;

create table if not exists public.financeiro_contas_bancarias (
  id uuid primary key default gen_random_uuid(),
  provedor text not null check (provedor in ('stone')),
  apelido text not null check (char_length(btrim(apelido)) between 2 and 120),
  conta_externa_id text not null check (char_length(btrim(conta_externa_id)) between 2 and 120),
  ambiente text not null check (ambiente in ('mock', 'stone_openbank')),
  ativo boolean not null default true,
  ultimo_saldo_disponivel numeric(12,2),
  ultimo_saldo_bloqueado numeric(12,2),
  ultimo_saldo_sincronizado_em timestamptz,
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  unique (provedor, conta_externa_id)
);

alter table public.financeiro_contas_bancarias enable row level security;
revoke all on public.financeiro_contas_bancarias from anon, authenticated;
grant select on public.financeiro_contas_bancarias to authenticated;
drop policy if exists financeiro_contas_bancarias_select on public.financeiro_contas_bancarias;
create policy financeiro_contas_bancarias_select
  on public.financeiro_contas_bancarias for select to authenticated
  using (public.can_access_finance_module());

create table if not exists public.financeiro_extrato_bancario (
  id uuid primary key default gen_random_uuid(),
  conta_bancaria_id uuid not null references public.financeiro_contas_bancarias(id) on delete restrict,
  transacao_externa_id text not null check (char_length(btrim(transacao_externa_id)) between 1 and 160),
  end_to_end_id text,
  txid text,
  tipo text not null check (tipo in ('credito', 'debito')),
  valor numeric(12,2) not null check (valor > 0),
  data_transacao timestamptz not null,
  descricao text not null check (char_length(btrim(descricao)) between 1 and 500),
  contraparte_nome text,
  status_conciliacao text not null default 'pendente' check (status_conciliacao in ('pendente', 'conciliado', 'ignorado')),
  movimento_financeiro_id uuid references public.movimentos_financeiros(id) on delete set null,
  conciliado_por uuid references auth.users(id) on delete set null,
  conciliado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (conta_bancaria_id, transacao_externa_id)
);

create unique index if not exists financeiro_extrato_movimento_uidx
  on public.financeiro_extrato_bancario (movimento_financeiro_id)
  where movimento_financeiro_id is not null;
create index if not exists financeiro_extrato_status_data_idx
  on public.financeiro_extrato_bancario (status_conciliacao, data_transacao desc);
create index if not exists financeiro_extrato_txid_idx
  on public.financeiro_extrato_bancario (txid)
  where txid is not null;

alter table public.financeiro_extrato_bancario enable row level security;
revoke all on public.financeiro_extrato_bancario from anon, authenticated;
grant select on public.financeiro_extrato_bancario to authenticated;
drop policy if exists financeiro_extrato_bancario_select on public.financeiro_extrato_bancario;
create policy financeiro_extrato_bancario_select
  on public.financeiro_extrato_bancario for select to authenticated
  using (public.can_access_finance_module());

create table if not exists public.livraria_cobrancas_pix (
  id uuid primary key default gen_random_uuid(),
  movimento_livraria_id uuid not null references public.movimentos_livraria(id) on delete cascade,
  provedor text not null default 'stone' check (provedor in ('stone')),
  txid text not null unique check (char_length(btrim(txid)) between 8 and 100),
  copia_e_cola text not null check (char_length(btrim(copia_e_cola)) >= 16),
  valor numeric(12,2) not null check (valor > 0),
  status text not null default 'ativa' check (status in ('ativa', 'paga', 'expirada', 'cancelada')),
  expira_em timestamptz not null,
  pago_em timestamptz,
  end_to_end_id text,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);

create unique index if not exists livraria_cobrancas_pix_movimento_ativa_paga_uidx
  on public.livraria_cobrancas_pix (movimento_livraria_id)
  where status in ('ativa', 'paga');

alter table public.livraria_cobrancas_pix enable row level security;
revoke all on public.livraria_cobrancas_pix from anon, authenticated;
grant select on public.livraria_cobrancas_pix to authenticated;
drop policy if exists livraria_cobrancas_pix_select on public.livraria_cobrancas_pix;
create policy livraria_cobrancas_pix_select
  on public.livraria_cobrancas_pix for select to authenticated
  using (public.can_access_library_module('livraria') or public.can_access_finance_module());

create or replace function public.finance_sync_bank_account_snapshot(
  p_provedor text,
  p_apelido text,
  p_conta_externa_id text,
  p_ambiente text,
  p_saldo_disponivel numeric,
  p_saldo_bloqueado numeric,
  p_sincronizado_em timestamptz,
  p_itens jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_conta_id uuid;
  v_item jsonb;
  v_inseridos integer := 0;
  v_ignorados integer := 0;
  v_rows integer := 0;
  v_valor numeric(12,2);
  v_tipo text;
  v_ext_id text;
  v_descricao text;
  v_data timestamptz;
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_provedor is null or p_provedor <> 'stone' then
    raise check_violation using message = 'Provedor bancário não suportado.';
  end if;
  if p_ambiente is null or p_ambiente not in ('mock', 'stone_openbank') then
    raise check_violation using message = 'Ambiente bancário inválido.';
  end if;
  if nullif(btrim(p_conta_externa_id), '') is null or nullif(btrim(p_apelido), '') is null then
    raise check_violation using message = 'Informe o apelido e o identificador da conta.';
  end if;
  if p_saldo_disponivel is null or p_saldo_bloqueado is null then
    raise check_violation using message = 'Saldos disponível e bloqueado são obrigatórios.';
  end if;
  if jsonb_typeof(coalesce(p_itens, '[]'::jsonb)) <> 'array' then
    raise check_violation using message = 'Lista de itens do extrato inválida.';
  end if;

  insert into public.financeiro_contas_bancarias (
    provedor, apelido, conta_externa_id, ambiente, ativo,
    ultimo_saldo_disponivel, ultimo_saldo_bloqueado, ultimo_saldo_sincronizado_em,
    atualizado_por, atualizado_em
  ) values (
    p_provedor, btrim(p_apelido), btrim(p_conta_externa_id), p_ambiente, true,
    round(p_saldo_disponivel, 2), round(p_saldo_bloqueado, 2), coalesce(p_sincronizado_em, now()),
    auth.uid(), now()
  )
  on conflict (provedor, conta_externa_id) do update set
    apelido = excluded.apelido,
    ambiente = excluded.ambiente,
    ativo = true,
    ultimo_saldo_disponivel = excluded.ultimo_saldo_disponivel,
    ultimo_saldo_bloqueado = excluded.ultimo_saldo_bloqueado,
    ultimo_saldo_sincronizado_em = excluded.ultimo_saldo_sincronizado_em,
    atualizado_por = excluded.atualizado_por,
    atualizado_em = excluded.atualizado_em
  returning id into v_conta_id;

  for v_item in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb))
  loop
    v_ext_id := nullif(btrim(v_item ->> 'transacao_externa_id'), '');
    v_tipo := nullif(btrim(v_item ->> 'tipo'), '');
    v_descricao := coalesce(nullif(btrim(v_item ->> 'descricao'), ''), 'Lançamento bancário');
    v_valor := (v_item ->> 'valor')::numeric(12,2);
    v_data := coalesce((v_item ->> 'data_transacao')::timestamptz, now());

    if v_ext_id is null or v_tipo not in ('credito', 'debito') or v_valor is null or v_valor <= 0 then
      raise check_violation using message = 'Item de extrato bancário inválido.';
    end if;

    insert into public.financeiro_extrato_bancario (
      conta_bancaria_id, transacao_externa_id, end_to_end_id, txid,
      tipo, valor, data_transacao, descricao, contraparte_nome
    ) values (
      v_conta_id,
      v_ext_id,
      nullif(btrim(v_item ->> 'end_to_end_id'), ''),
      nullif(btrim(v_item ->> 'txid'), ''),
      v_tipo,
      v_valor,
      v_data,
      left(v_descricao, 500),
      nullif(btrim(v_item ->> 'contraparte_nome'), '')
    ) on conflict (conta_bancaria_id, transacao_externa_id) do nothing;

    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      v_inseridos := v_inseridos + 1;
    else
      v_ignorados := v_ignorados + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'conta_id', v_conta_id,
    'inseridos', v_inseridos,
    'ignorados', v_ignorados
  );
end;
$$;

revoke all on function public.finance_sync_bank_account_snapshot(text, text, text, text, numeric, numeric, timestamptz, jsonb) from public, anon;
grant execute on function public.finance_sync_bank_account_snapshot(text, text, text, text, numeric, numeric, timestamptz, jsonb) to authenticated;

create or replace function public.finance_reconcile_statement_entry(
  p_extrato_id uuid,
  p_movimento_financeiro_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_extrato public.financeiro_extrato_bancario%rowtype;
  v_movimento public.movimentos_financeiros%rowtype;
  v_tipo_esperado text;
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;

  select * into v_extrato
    from public.financeiro_extrato_bancario
    where id = p_extrato_id
    for update;
  if not found then
    raise check_violation using message = 'Item do extrato bancário não encontrado.';
  end if;

  if v_extrato.status_conciliacao = 'conciliado' then
    if v_extrato.movimento_financeiro_id = p_movimento_financeiro_id then
      return true;
    end if;
    raise check_violation using message = 'Este item de extrato já está conciliado com outro lançamento.';
  end if;
  if v_extrato.status_conciliacao = 'ignorado' then
    raise check_violation using message = 'Itens ignorados não podem ser conciliados diretamente.';
  end if;

  select * into v_movimento
    from public.movimentos_financeiros
    where id = p_movimento_financeiro_id
    for update;
  if not found then
    raise check_violation using message = 'Lançamento financeiro não encontrado.';
  end if;

  v_tipo_esperado := case when v_extrato.tipo = 'credito' then 'entrada' else 'saida' end;
  if v_movimento.tipo is distinct from v_tipo_esperado then
    raise check_violation using message = 'O sentido do lançamento não corresponde ao item do extrato.';
  end if;
  if round(v_movimento.valor, 2) <> round(v_extrato.valor, 2) then
    raise check_violation using message = 'O valor do lançamento diverge do item do extrato.';
  end if;
  if exists (
    select 1 from public.financeiro_extrato_bancario
    where movimento_financeiro_id = p_movimento_financeiro_id
      and id <> p_extrato_id
  ) then
    raise check_violation using message = 'Este lançamento já está conciliado com outro item do extrato.';
  end if;

  update public.financeiro_extrato_bancario
    set status_conciliacao = 'conciliado',
        movimento_financeiro_id = p_movimento_financeiro_id,
        conciliado_por = auth.uid(),
        conciliado_em = now()
    where id = p_extrato_id;

  return true;
end;
$$;

revoke all on function public.finance_reconcile_statement_entry(uuid, uuid) from public, anon;
grant execute on function public.finance_reconcile_statement_entry(uuid, uuid) to authenticated;

create or replace function public.finance_ignore_statement_entry(p_extrato_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_extrato public.financeiro_extrato_bancario%rowtype;
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;

  select * into v_extrato
    from public.financeiro_extrato_bancario
    where id = p_extrato_id
    for update;
  if not found then
    raise check_violation using message = 'Item do extrato bancário não encontrado.';
  end if;
  if v_extrato.status_conciliacao = 'conciliado' then
    raise check_violation using message = 'Não é possível ignorar um item já conciliado.';
  end if;

  update public.financeiro_extrato_bancario
    set status_conciliacao = 'ignorado',
        conciliado_por = auth.uid(),
        conciliado_em = now()
    where id = p_extrato_id;

  return true;
end;
$$;

revoke all on function public.finance_ignore_statement_entry(uuid) from public, anon;
grant execute on function public.finance_ignore_statement_entry(uuid) to authenticated;

create or replace function public.store_create_pix_charge(
  p_movimento_livraria_id uuid,
  p_txid text,
  p_copia_e_cola text,
  p_expira_em timestamptz,
  p_provedor text default 'stone'
)
returns public.livraria_cobrancas_pix
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_movimento public.movimentos_livraria%rowtype;
  v_cobranca public.livraria_cobrancas_pix%rowtype;
begin
  if not public.can_access_library_module('livraria') then
    raise insufficient_privilege using message = 'Acesso ao módulo Livraria necessário.';
  end if;
  if p_provedor is null or p_provedor <> 'stone' then
    raise check_violation using message = 'Provedor Pix não suportado.';
  end if;
  if nullif(btrim(p_txid), '') is null or char_length(btrim(p_txid)) < 8 then
    raise check_violation using message = 'txid Pix inválido.';
  end if;
  if nullif(btrim(p_copia_e_cola), '') is null or char_length(btrim(p_copia_e_cola)) < 16 then
    raise check_violation using message = 'Código Pix copia e cola inválido.';
  end if;

  select * into v_movimento
    from public.movimentos_livraria
    where id = p_movimento_livraria_id
    for update;
  if not found or v_movimento.tipo is distinct from 'venda' then
    raise check_violation using message = 'Venda não encontrada.';
  end if;
  if v_movimento.status_pagamento is distinct from 'pendente' or coalesce(v_movimento.valor_total, 0) <= 0 then
    raise check_violation using message = 'Somente vendas pendentes com valor positivo podem gerar cobrança Pix.';
  end if;

  select * into v_cobranca
    from public.livraria_cobrancas_pix
    where movimento_livraria_id = p_movimento_livraria_id
      and status in ('ativa', 'paga')
    limit 1;
  if found then
    return v_cobranca;
  end if;

  insert into public.livraria_cobrancas_pix (
    movimento_livraria_id, provedor, txid, copia_e_cola,
    valor, status, expira_em, criado_por
  ) values (
    v_movimento.id, p_provedor, btrim(p_txid), btrim(p_copia_e_cola),
    round(v_movimento.valor_total, 2), 'ativa', coalesce(p_expira_em, now() + interval '1 hour'), auth.uid()
  ) returning * into v_cobranca;

  return v_cobranca;
end;
$$;

revoke all on function public.store_create_pix_charge(uuid, text, text, timestamptz, text) from public, anon;
grant execute on function public.store_create_pix_charge(uuid, text, text, timestamptz, text) to authenticated;

create or replace function public.store_confirm_pix_payment(
  p_txid text,
  p_end_to_end_id text,
  p_valor_pago numeric,
  p_transacao_externa_id text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_cobranca public.livraria_cobrancas_pix%rowtype;
  v_movimento public.movimentos_livraria%rowtype;
  v_titulo text;
  v_fin_id uuid;
  v_extrato_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role'
    and not public.can_access_library_module('livraria')
    and not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Permissão insuficiente para confirmar pagamento Pix.';
  end if;

  if nullif(btrim(p_txid), '') is null then
    raise check_violation using message = 'txid Pix obrigatório.';
  end if;
  if p_valor_pago is null or p_valor_pago <= 0 then
    raise check_violation using message = 'Valor pago inválido.';
  end if;

  select * into v_cobranca
    from public.livraria_cobrancas_pix
    where txid = btrim(p_txid)
    for update;
  if not found then
    raise check_violation using message = 'Cobrança Pix não encontrada.';
  end if;

  if round(p_valor_pago, 2) <> round(v_cobranca.valor, 2) then
    raise check_violation using message = 'O valor pago diverge do valor da cobrança Pix.';
  end if;

  if v_cobranca.status = 'paga' then
    return true;
  end if;
  if v_cobranca.status in ('cancelada', 'expirada') then
    raise check_violation using message = 'Cobrança Pix não está mais ativa.';
  end if;

  select * into v_movimento
    from public.movimentos_livraria
    where id = v_cobranca.movimento_livraria_id
    for update;
  if not found or v_movimento.tipo is distinct from 'venda' then
    raise check_violation using message = 'Venda vinculada não encontrada.';
  end if;

  update public.livraria_cobrancas_pix
    set status = 'paga',
        pago_em = now(),
        end_to_end_id = coalesce(nullif(btrim(p_end_to_end_id), ''), end_to_end_id)
    where id = v_cobranca.id;

  if v_movimento.status_pagamento is distinct from 'pago' then
    update public.movimentos_livraria
      set status_pagamento = 'pago',
          forma_pagamento = 'pix'
      where id = v_movimento.id;
  end if;

  select titulo into v_titulo from public.produtos_livraria where id = v_movimento.produto_id;

  insert into public.movimentos_financeiros (
    tipo, categoria, descricao, valor, data, pessoa_id, lancado_por,
    origem_modulo, origem_tipo, origem_id
  ) values (
    'entrada',
    'venda_livraria',
    'Venda de livro (Pix Stone ' || btrim(p_txid) || '): ' || coalesce(v_titulo, 'produto'),
    round(v_cobranca.valor, 2),
    current_date,
    v_movimento.pessoa_id,
    auth.uid(),
    'livraria',
    'movimento_livraria',
    v_movimento.id
  ) on conflict (origem_modulo, origem_tipo, origem_id) where origem_id is not null do nothing;

  select id into v_fin_id
    from public.movimentos_financeiros
    where origem_modulo = 'livraria'
      and origem_tipo = 'movimento_livraria'
      and origem_id = v_movimento.id;

  if v_fin_id is not null then
    select id into v_extrato_id
      from public.financeiro_extrato_bancario
      where status_conciliacao = 'pendente'
        and tipo = 'credito'
        and round(valor, 2) = round(v_cobranca.valor, 2)
        and (
          txid = btrim(p_txid)
          or (nullif(btrim(p_end_to_end_id), '') is not null and end_to_end_id = btrim(p_end_to_end_id))
          or (nullif(btrim(p_transacao_externa_id), '') is not null and transacao_externa_id = btrim(p_transacao_externa_id))
        )
      order by data_transacao desc
      limit 1
      for update;

    if found and not exists (
      select 1 from public.financeiro_extrato_bancario where movimento_financeiro_id = v_fin_id
    ) then
      update public.financeiro_extrato_bancario
        set status_conciliacao = 'conciliado',
            movimento_financeiro_id = v_fin_id,
            conciliado_por = auth.uid(),
            conciliado_em = now()
        where id = v_extrato_id;
    end if;
  end if;

  return true;
end;
$$;

revoke all on function public.store_confirm_pix_payment(text, text, numeric, text) from public, anon;
grant execute on function public.store_confirm_pix_payment(text, text, numeric, text) to authenticated, service_role;

commit;
