begin;

create table public.financeiro_orcamentos (
  id uuid primary key default gen_random_uuid(),
  modulo text not null check (modulo in ('biblioteca_aquisicoes')),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  periodo_inicio date not null,
  periodo_fim date not null,
  limite numeric(12,2) not null check (limite between 0.01 and 9999999999.99),
  centro_custo_id uuid references public.centros_custo(id) on delete restrict,
  ativo boolean not null default true,
  criado_por uuid not null references auth.users(id),
  atualizado_por uuid not null references auth.users(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint financeiro_orcamentos_periodo_check check (periodo_fim >= periodo_inicio)
);
create index financeiro_orcamentos_biblioteca_periodo_idx
  on public.financeiro_orcamentos (periodo_inicio, periodo_fim, centro_custo_id)
  where modulo = 'biblioteca_aquisicoes';
alter table public.financeiro_orcamentos enable row level security;
revoke all on public.financeiro_orcamentos from anon, authenticated;
grant select on public.financeiro_orcamentos to authenticated;
create policy financeiro_orcamentos_read on public.financeiro_orcamentos
  for select to authenticated using (public.can_access_finance_module());

create table public.financeiro_orcamento_eventos (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.financeiro_orcamentos(id) on delete restrict,
  acao text not null check (acao in ('criado', 'alterado', 'desativado', 'reativado')),
  estado_anterior jsonb,
  estado_novo jsonb not null,
  realizado_por uuid not null references auth.users(id),
  realizado_em timestamptz not null default now()
);
create index financeiro_orcamento_eventos_orcamento_idx
  on public.financeiro_orcamento_eventos (orcamento_id, realizado_em desc, id desc);
alter table public.financeiro_orcamento_eventos enable row level security;
revoke all on public.financeiro_orcamento_eventos from anon, authenticated;
grant select on public.financeiro_orcamento_eventos to authenticated;
create policy financeiro_orcamento_eventos_read on public.financeiro_orcamento_eventos
  for select to authenticated using (public.can_access_finance_module());

create table public.financeiro_orcamento_compromissos (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.financeiro_orcamentos(id) on delete restrict,
  pedido_aquisicao_id uuid not null unique references public.biblioteca_pedidos_aquisicao(id) on delete restrict,
  valor_total numeric(12,2) not null check (valor_total > 0),
  valor_pago numeric(12,2) not null default 0 check (valor_pago >= 0 and valor_pago <= valor_total),
  liberado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index financeiro_orcamento_compromissos_orcamento_idx
  on public.financeiro_orcamento_compromissos (orcamento_id, pedido_aquisicao_id);
alter table public.financeiro_orcamento_compromissos enable row level security;
revoke all on public.financeiro_orcamento_compromissos from anon, authenticated;
grant select on public.financeiro_orcamento_compromissos to authenticated;
create policy financeiro_orcamento_compromissos_read on public.financeiro_orcamento_compromissos
  for select to authenticated using (public.can_access_finance_module());

create or replace function public.finance_orcamento_biblioteca_salvar(
  p_id uuid,
  p_nome text,
  p_periodo_inicio date,
  p_periodo_fim date,
  p_limite numeric,
  p_centro_custo_id uuid default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_orcamento public.financeiro_orcamentos%rowtype;
  v_id uuid;
  v_utilizado numeric(12,2);
  v_acao text;
begin
  if auth.uid() is null or not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 2 and 120
    or p_periodo_inicio is null or p_periodo_fim is null or p_periodo_fim < p_periodo_inicio
    or p_limite is null or p_limite <= 0 or p_limite > 9999999999.99 or round(p_limite, 2) <> p_limite then
    raise check_violation using message = 'Informe nome, período e limite válidos para o orçamento.';
  end if;
  if p_centro_custo_id is not null and not exists (
    select 1 from public.centros_custo where id = p_centro_custo_id and ativo is true
  ) then raise check_violation using message = 'Selecione um centro de custo ativo.'; end if;

  lock table public.financeiro_orcamentos in share row exclusive mode;
  if p_id is not null then
    select * into v_orcamento from public.financeiro_orcamentos
      where id = p_id and modulo = 'biblioteca_aquisicoes' for update;
    if not found then raise no_data_found using message = 'Orçamento da Biblioteca não encontrado.'; end if;
    if exists (
      select 1 from public.financeiro_orcamento_compromissos where orcamento_id = p_id
    ) and (v_orcamento.periodo_inicio <> p_periodo_inicio or v_orcamento.periodo_fim <> p_periodo_fim
      or v_orcamento.centro_custo_id is distinct from p_centro_custo_id) then
      raise check_violation using message = 'Período e centro de custo não podem mudar após um pedido comprometer o orçamento.';
    end if;
  end if;

  if exists (
    select 1 from public.financeiro_orcamentos other
    where other.modulo = 'biblioteca_aquisicoes' and other.ativo
      and other.id is distinct from p_id
      and other.centro_custo_id is not distinct from p_centro_custo_id
      and daterange(other.periodo_inicio, other.periodo_fim, '[]')
        && daterange(p_periodo_inicio, p_periodo_fim, '[]')
  ) then raise unique_violation using message = 'Já existe orçamento ativo sobreposto para este período e centro de custo.'; end if;

  if p_id is not null then
    select coalesce(sum(case when compromisso.liberado_em is null
      then compromisso.valor_total else compromisso.valor_pago end), 0)::numeric(12,2)
      into v_utilizado from public.financeiro_orcamento_compromissos compromisso
      where compromisso.orcamento_id = p_id;
    if p_limite < v_utilizado then
      raise check_violation using message = 'O limite não pode ficar abaixo do valor já comprometido ou realizado.';
    end if;
    update public.financeiro_orcamentos set
      nome = btrim(p_nome), periodo_inicio = p_periodo_inicio, periodo_fim = p_periodo_fim,
      limite = p_limite, centro_custo_id = p_centro_custo_id,
      ativo = true, atualizado_por = auth.uid(), atualizado_em = now()
      where id = p_id returning id into v_id;
    v_acao := case when v_orcamento.ativo then 'alterado' else 'reativado' end;
  else
    insert into public.financeiro_orcamentos
      (modulo, nome, periodo_inicio, periodo_fim, limite, centro_custo_id, criado_por, atualizado_por)
    values ('biblioteca_aquisicoes', btrim(p_nome), p_periodo_inicio, p_periodo_fim,
      p_limite, p_centro_custo_id, auth.uid(), auth.uid())
    returning id into v_id;
    v_acao := 'criado';
  end if;

  insert into public.financeiro_orcamento_eventos
    (orcamento_id, acao, estado_anterior, estado_novo, realizado_por)
  values (v_id, v_acao, case when p_id is null then null else to_jsonb(v_orcamento) end,
    (select to_jsonb(orcamento) from public.financeiro_orcamentos orcamento where orcamento.id = v_id), auth.uid());
  return v_id;
end;
$$;

create or replace function public.finance_orcamento_biblioteca_desativar(p_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_orcamento public.financeiro_orcamentos%rowtype;
begin
  if auth.uid() is null or not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  select * into v_orcamento from public.financeiro_orcamentos
    where id = p_id and modulo = 'biblioteca_aquisicoes' for update;
  if not found or not v_orcamento.ativo then return false; end if;
  update public.financeiro_orcamentos set ativo = false, atualizado_por = auth.uid(), atualizado_em = now()
    where id = p_id;
  insert into public.financeiro_orcamento_eventos
    (orcamento_id, acao, estado_anterior, estado_novo, realizado_por)
  values (p_id, 'desativado', to_jsonb(v_orcamento),
    jsonb_build_object('id', p_id, 'ativo', false), auth.uid());
  return true;
end;
$$;

create or replace function public.finance_listar_orcamentos_biblioteca()
returns table (
  id uuid, nome text, periodo_inicio date, periodo_fim date, limite numeric,
  centro_custo_id uuid, centro_custo text, ativo boolean,
  valor_utilizado numeric, valor_pago numeric, valor_reservado numeric, saldo_disponivel numeric
)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if not public.can_access_finance_module() then
    raise insufficient_privilege using message = 'Acesso ao módulo Financeiro necessário.';
  end if;
  return query
  select budget.id, budget.nome, budget.periodo_inicio, budget.periodo_fim, budget.limite,
    budget.centro_custo_id, center.nome, budget.ativo,
    coalesce(sum(case when commitment.liberado_em is null
      then commitment.valor_total else commitment.valor_pago end), 0)::numeric(12,2),
    coalesce(sum(commitment.valor_pago), 0)::numeric(12,2),
    coalesce(sum(case when commitment.liberado_em is null
      then commitment.valor_total - commitment.valor_pago else 0 end), 0)::numeric(12,2),
    (budget.limite - coalesce(sum(case when commitment.liberado_em is null
      then commitment.valor_total else commitment.valor_pago end), 0))::numeric(12,2)
  from public.financeiro_orcamentos budget
  left join public.centros_custo center on center.id = budget.centro_custo_id
  left join public.financeiro_orcamento_compromissos commitment on commitment.orcamento_id = budget.id
  where budget.modulo = 'biblioteca_aquisicoes'
  group by budget.id, center.nome
  order by budget.periodo_inicio desc, budget.nome;
end;
$$;

create or replace function public.finance_orcamento_aquisicao_reservar()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_total numeric(12,2);
  v_centro_id uuid;
  v_orcamento public.financeiro_orcamentos%rowtype;
  v_utilizado numeric(12,2);
  v_preco_incompleto boolean;
begin
  if old.status is not distinct from new.status or new.status <> 'aprovado' then return new; end if;
  select config.centro_custo_aquisicao_id into v_centro_id
    from public.biblioteca_financeiro_configuracoes config where config.id is true;
  select coalesce(bool_or(item.preco_unitario is null), false),
    (coalesce(sum(item.preco_unitario * item.quantidade_solicitada), 0)
    + coalesce((select quote.frete from public.biblioteca_cotacoes_aquisicao quote
      where quote.pedido_id = new.id and quote.selecionada limit 1), 0))::numeric(12,2)
    into v_preco_incompleto, v_total
  from public.biblioteca_itens_pedido_aquisicao item where item.pedido_id = new.id;

  select * into v_orcamento from public.financeiro_orcamentos budget
  where budget.modulo = 'biblioteca_aquisicoes' and budget.ativo
    and budget.centro_custo_id is not distinct from v_centro_id
    and current_date between budget.periodo_inicio and budget.periodo_fim
  order by budget.id limit 1 for update;
  if not found then return new; end if;
  if v_preco_incompleto then
    raise check_violation using message = 'Informe preço para todos os itens antes de comprometer o orçamento.';
  end if;
  if v_total is null or v_total <= 0 then
    raise check_violation using message = 'O pedido precisa ter valor positivo para comprometer o orçamento.';
  end if;

  select coalesce(sum(case when commitment.liberado_em is null
    then commitment.valor_total else commitment.valor_pago end), 0)::numeric(12,2)
    into v_utilizado from public.financeiro_orcamento_compromissos commitment
    where commitment.orcamento_id = v_orcamento.id;
  if v_total > v_orcamento.limite - v_utilizado then
    raise check_violation using message = 'Saldo insuficiente no orçamento financeiro aplicável à Biblioteca.';
  end if;
  insert into public.financeiro_orcamento_compromissos (orcamento_id, pedido_aquisicao_id, valor_total)
  values (v_orcamento.id, new.id, v_total);
  return new;
end;
$$;

create or replace function public.finance_orcamento_aquisicao_liberar()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if old.status is distinct from new.status and new.status = 'cancelado' then
    update public.financeiro_orcamento_compromissos
      set liberado_em = coalesce(liberado_em, now())
      where pedido_aquisicao_id = new.id;
  end if;
  return new;
end;
$$;

create or replace function public.finance_orcamento_aquisicao_pagamento()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  update public.financeiro_orcamento_compromissos
    set valor_pago = valor_pago + new.valor
    where pedido_aquisicao_id = new.pedido_id and valor_pago + new.valor <= valor_total;
  return new;
end;
$$;

create trigger financeiro_orcamento_aquisicao_ao_aprovar
  before update of status on public.biblioteca_pedidos_aquisicao
  for each row execute function public.finance_orcamento_aquisicao_reservar();
create trigger financeiro_orcamento_aquisicao_ao_cancelar
  after update of status on public.biblioteca_pedidos_aquisicao
  for each row execute function public.finance_orcamento_aquisicao_liberar();
create trigger financeiro_orcamento_aquisicao_ao_pagar
  after insert on public.biblioteca_aquisicao_pagamentos
  for each row execute function public.finance_orcamento_aquisicao_pagamento();

revoke all on function public.finance_orcamento_biblioteca_salvar(uuid, text, date, date, numeric, uuid) from public, anon;
revoke all on function public.finance_orcamento_biblioteca_desativar(uuid) from public, anon;
revoke all on function public.finance_listar_orcamentos_biblioteca() from public, anon;
revoke all on function public.finance_orcamento_aquisicao_reservar() from public, anon, authenticated;
revoke all on function public.finance_orcamento_aquisicao_liberar() from public, anon, authenticated;
revoke all on function public.finance_orcamento_aquisicao_pagamento() from public, anon, authenticated;
grant execute on function public.finance_orcamento_biblioteca_salvar(uuid, text, date, date, numeric, uuid) to authenticated;
grant execute on function public.finance_orcamento_biblioteca_desativar(uuid) to authenticated;
grant execute on function public.finance_listar_orcamentos_biblioteca() to authenticated;

commit;
