begin;

alter table public.biblioteca_financeiro_configuracoes
  add column if not exists conta_despesa_aquisicao_id uuid references public.plano_contas(id) on delete restrict,
  add column if not exists centro_custo_aquisicao_id uuid references public.centros_custo(id) on delete set null;

create table public.biblioteca_aquisicao_pagamentos (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.biblioteca_pedidos_aquisicao(id) on delete restrict,
  valor numeric(10,2) not null check (valor > 0),
  data_pagamento date not null default current_date,
  forma_pagamento text not null check (forma_pagamento in ('dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia')),
  referencia text check (referencia is null or char_length(referencia) <= 100),
  observacao text check (observacao is null or char_length(observacao) <= 1000),
  chave_idempotencia uuid not null unique,
  movimento_financeiro_id uuid unique references public.movimentos_financeiros(id) on delete restrict,
  registrado_por uuid references auth.users(id) on delete set null,
  registrado_em timestamptz not null default now()
);

create index biblioteca_aquisicao_pagamentos_pedido_idx
  on public.biblioteca_aquisicao_pagamentos (pedido_id, data_pagamento, id);
alter table public.biblioteca_aquisicao_pagamentos enable row level security;
revoke all on public.biblioteca_aquisicao_pagamentos from anon, authenticated;
grant select on public.biblioteca_aquisicao_pagamentos to authenticated;
create policy biblioteca_aquisicao_pagamentos_finance_read
  on public.biblioteca_aquisicao_pagamentos for select to authenticated
  using (public.can_access_finance_module());

create or replace function public.finance_listar_aquisicoes_biblioteca()
returns table (
  pedido_id uuid,
  numero text,
  fornecedor text,
  status text,
  valor_aprovado numeric,
  valor_pago numeric,
  saldo numeric,
  pagamentos jsonb
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  return query
  with order_totals as (
    select pedido.id,
      pedido.numero,
      fornecedor.nome as fornecedor,
      pedido.status,
      (sum(item.preco_unitario * item.quantidade_solicitada)
        + coalesce(max(cotacao.frete), 0))::numeric(12,2) as total,
      coalesce((
        select sum(pagamento.valor)::numeric(12,2)
        from public.biblioteca_aquisicao_pagamentos pagamento where pagamento.pedido_id = pedido.id
      ), 0)::numeric(12,2) as pago
    from public.biblioteca_pedidos_aquisicao pedido
    join public.biblioteca_fornecedores fornecedor on fornecedor.id = pedido.fornecedor_id
    join public.biblioteca_itens_pedido_aquisicao item on item.pedido_id = pedido.id
    left join public.biblioteca_cotacoes_aquisicao cotacao on cotacao.pedido_id = pedido.id and cotacao.selecionada
    where (pedido.status in ('aprovado', 'parcial', 'recebido')
        or exists (select 1 from public.biblioteca_aquisicao_pagamentos historico where historico.pedido_id = pedido.id))
      and not exists (select 1 from public.biblioteca_itens_pedido_aquisicao incomplete where incomplete.pedido_id = pedido.id and incomplete.preco_unitario is null)
    group by pedido.id, fornecedor.nome
  )
  select total.id, total.numero, total.fornecedor, total.status, total.total, total.pago,
    greatest(total.total - total.pago, 0)::numeric(12,2),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pagamento.id, 'valor', pagamento.valor, 'data_pagamento', pagamento.data_pagamento,
        'forma_pagamento', pagamento.forma_pagamento, 'referencia', pagamento.referencia,
        'observacao', pagamento.observacao, 'registrado_em', pagamento.registrado_em
      ) order by pagamento.data_pagamento desc, pagamento.id desc)
      from public.biblioteca_aquisicao_pagamentos pagamento where pagamento.pedido_id = total.id
    ), '[]'::jsonb)
  from order_totals total
  where total.total > 0
  order by total.status, total.numero desc;
end;
$$;

create or replace function public.finance_configure_biblioteca_aquisicoes(
  p_conta_despesa_id uuid,
  p_centro_custo_id uuid default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_conta_despesa_id is not null and not exists (
    select 1 from public.plano_contas where id = p_conta_despesa_id and tipo = 'despesa' and status = 'ativo'
  ) then raise check_violation using message = 'Selecione uma conta de despesa ativa.'; end if;
  if p_centro_custo_id is not null and not exists (
    select 1 from public.centros_custo where id = p_centro_custo_id and ativo is true
  ) then raise check_violation using message = 'Selecione um centro de custo ativo.'; end if;

  insert into public.biblioteca_financeiro_configuracoes
    (id, conta_despesa_aquisicao_id, centro_custo_aquisicao_id, atualizado_por, atualizado_em)
  values (true, p_conta_despesa_id, p_centro_custo_id, auth.uid(), now())
  on conflict (id) do update set
    conta_despesa_aquisicao_id = excluded.conta_despesa_aquisicao_id,
    centro_custo_aquisicao_id = excluded.centro_custo_aquisicao_id,
    atualizado_por = excluded.atualizado_por,
    atualizado_em = excluded.atualizado_em;

  update public.movimentos_financeiros
  set conta_id = p_conta_despesa_id, centro_custo_id = p_centro_custo_id
  where origem_modulo = 'biblioteca' and origem_tipo = 'pagamento_aquisicao_biblioteca';
  return true;
end;
$$;

create or replace function public.biblioteca_registrar_pagamento_aquisicao(
  p_pedido_id uuid,
  p_valor numeric,
  p_data_pagamento date,
  p_forma_pagamento text,
  p_chave_idempotencia uuid,
  p_referencia text default null,
  p_observacao text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pedido public.biblioteca_pedidos_aquisicao%rowtype;
  v_pagamento public.biblioteca_aquisicao_pagamentos%rowtype;
  v_conta_id uuid;
  v_centro_id uuid;
  v_total_pedido numeric(12,2);
  v_total_pago numeric(12,2);
  v_frete numeric(12,2) := 0;
  v_movimento_id uuid;
  v_pagamento_id uuid;
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if p_pedido_id is null or p_valor is null or p_valor <= 0 or p_valor > 99999999.99
    or round(p_valor, 2) <> p_valor or p_data_pagamento is null
    or p_forma_pagamento is null
    or p_forma_pagamento not in ('dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia')
    or p_chave_idempotencia is null or char_length(coalesce(p_referencia, '')) > 100
    or char_length(coalesce(p_observacao, '')) > 1000 then
    raise check_violation using message = 'Dados do pagamento da aquisição inválidos.';
  end if;

  select * into v_pedido from public.biblioteca_pedidos_aquisicao where id = p_pedido_id for update;
  if not found or v_pedido.status not in ('aprovado', 'parcial', 'recebido') then
    raise check_violation using message = 'O pedido precisa estar aprovado antes de registrar pagamento.';
  end if;
  select * into v_pagamento from public.biblioteca_aquisicao_pagamentos where chave_idempotencia = p_chave_idempotencia;
  if found then
    if v_pagamento.pedido_id <> p_pedido_id or v_pagamento.valor <> p_valor
      or v_pagamento.data_pagamento <> p_data_pagamento or v_pagamento.forma_pagamento <> p_forma_pagamento
      or v_pagamento.referencia is distinct from nullif(btrim(p_referencia), '')
      or v_pagamento.observacao is distinct from nullif(btrim(p_observacao), '') then
      raise check_violation using message = 'A chave já foi usada em outro pagamento.';
    end if;
    return v_pagamento.id;
  end if;

  if exists (
    select 1 from public.biblioteca_itens_pedido_aquisicao
    where pedido_id = p_pedido_id and preco_unitario is null
  ) then raise check_violation using message = 'Todos os itens precisam ter preço para registrar pagamentos.'; end if;
  select coalesce(sum(item.preco_unitario * item.quantidade_solicitada), 0)::numeric(12,2)
    into v_total_pedido from public.biblioteca_itens_pedido_aquisicao item where item.pedido_id = p_pedido_id;
  select coalesce(cotacao.frete, 0) into v_frete
    from public.biblioteca_cotacoes_aquisicao cotacao where cotacao.pedido_id = p_pedido_id and cotacao.selecionada;
  v_total_pedido := v_total_pedido + coalesce(v_frete, 0);
  if v_total_pedido <= 0 then
    raise check_violation using message = 'O pedido não possui um valor total positivo para pagamento.';
  end if;
  select coalesce(sum(pagamento.valor), 0)::numeric(12,2) into v_total_pago
    from public.biblioteca_aquisicao_pagamentos pagamento where pagamento.pedido_id = p_pedido_id;
  if p_valor > v_total_pedido - v_total_pago then
    raise check_violation using message = 'O pagamento excede o saldo aprovado do pedido.';
  end if;

  select conta_despesa_aquisicao_id, centro_custo_aquisicao_id
    into v_conta_id, v_centro_id from public.biblioteca_financeiro_configuracoes where id is true;
  if v_conta_id is null then
    raise check_violation using message = 'Configure a conta de despesa das aquisições da Biblioteca.';
  end if;
  insert into public.biblioteca_aquisicao_pagamentos
    (pedido_id, valor, data_pagamento, forma_pagamento, referencia, observacao, chave_idempotencia, registrado_por)
  values (p_pedido_id, p_valor, p_data_pagamento, p_forma_pagamento, nullif(btrim(p_referencia), ''), nullif(btrim(p_observacao), ''), p_chave_idempotencia, auth.uid())
  returning id into v_pagamento_id;

  insert into public.movimentos_financeiros (
    tipo, conta_id, categoria, descricao, valor, data, centro_custo_id, lancado_por,
    origem_modulo, origem_tipo, origem_id
  ) values (
    'saida', v_conta_id, 'aquisicao_biblioteca', 'Pagamento da aquisição ' || v_pedido.numero,
    p_valor, p_data_pagamento, v_centro_id, auth.uid(),
    'biblioteca', 'pagamento_aquisicao_biblioteca', v_pagamento_id
  ) returning id into v_movimento_id;
  update public.biblioteca_aquisicao_pagamentos
    set movimento_financeiro_id = v_movimento_id where id = v_pagamento_id;
  return v_pagamento_id;
end;
$$;

revoke all on function public.finance_configure_biblioteca_aquisicoes(uuid, uuid) from public, anon;
revoke all on function public.finance_listar_aquisicoes_biblioteca() from public, anon;
revoke all on function public.biblioteca_registrar_pagamento_aquisicao(uuid, numeric, date, text, uuid, text, text) from public, anon;
grant execute on function public.finance_configure_biblioteca_aquisicoes(uuid, uuid) to authenticated;
grant execute on function public.finance_listar_aquisicoes_biblioteca() to authenticated;
grant execute on function public.biblioteca_registrar_pagamento_aquisicao(uuid, numeric, date, text, uuid, text, text) to authenticated;

commit;
