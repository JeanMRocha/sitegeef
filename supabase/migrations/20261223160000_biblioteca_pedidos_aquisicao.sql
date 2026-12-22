begin;

create sequence public.biblioteca_pedido_aquisicao_numero_seq;

create table public.biblioteca_pedidos_aquisicao (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  fornecedor_id uuid not null references public.biblioteca_fornecedores(id) on delete restrict,
  status text not null default 'rascunho' check (status in ('rascunho', 'solicitado', 'aprovado', 'parcial', 'recebido', 'cancelado')),
  observacao text check (observacao is null or char_length(observacao) <= 2000),
  criado_por uuid not null references auth.users(id),
  solicitado_por uuid references auth.users(id),
  solicitado_em timestamptz,
  aprovado_por uuid references auth.users(id),
  aprovado_em timestamptz,
  cancelado_por uuid references auth.users(id),
  cancelado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.biblioteca_itens_pedido_aquisicao (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.biblioteca_pedidos_aquisicao(id) on delete restrict,
  obra_id uuid not null references public.obras(id) on delete restrict,
  quantidade_solicitada integer not null check (quantidade_solicitada between 1 and 1000),
  quantidade_recebida integer not null default 0 check (quantidade_recebida between 0 and quantidade_solicitada),
  preco_unitario numeric(12,2) check (preco_unitario is null or preco_unitario >= 0),
  criado_em timestamptz not null default now(),
  unique (pedido_id, obra_id)
);

create table public.biblioteca_pedido_aquisicao_eventos (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.biblioteca_pedidos_aquisicao(id) on delete restrict,
  item_id uuid references public.biblioteca_itens_pedido_aquisicao(id) on delete restrict,
  acao text not null check (acao in ('criado', 'item_adicionado', 'solicitado', 'aprovado', 'recebido', 'cancelado')),
  quantidade integer,
  motivo text,
  realizado_por uuid not null references auth.users(id),
  realizado_em timestamptz not null default now()
);

create index biblioteca_pedidos_aquisicao_status_idx on public.biblioteca_pedidos_aquisicao (status, criado_em desc);
create index biblioteca_itens_pedido_aquisicao_pedido_idx on public.biblioteca_itens_pedido_aquisicao (pedido_id);
create index biblioteca_pedido_aquisicao_eventos_pedido_idx on public.biblioteca_pedido_aquisicao_eventos (pedido_id, realizado_em desc);

alter table public.biblioteca_pedidos_aquisicao enable row level security;
alter table public.biblioteca_itens_pedido_aquisicao enable row level security;
alter table public.biblioteca_pedido_aquisicao_eventos enable row level security;
revoke all on public.biblioteca_pedidos_aquisicao, public.biblioteca_itens_pedido_aquisicao, public.biblioteca_pedido_aquisicao_eventos from anon, authenticated;
grant select on public.biblioteca_pedidos_aquisicao, public.biblioteca_itens_pedido_aquisicao, public.biblioteca_pedido_aquisicao_eventos to authenticated;
grant usage, select on sequence public.biblioteca_pedido_aquisicao_numero_seq to authenticated;
create policy biblioteca_pedidos_aquisicao_select on public.biblioteca_pedidos_aquisicao for select to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy biblioteca_itens_pedido_aquisicao_select on public.biblioteca_itens_pedido_aquisicao for select to authenticated
  using (exists (select 1 from public.biblioteca_pedidos_aquisicao pedido where pedido.id = pedido_id));
create policy biblioteca_pedido_aquisicao_eventos_select on public.biblioteca_pedido_aquisicao_eventos for select to authenticated
  using (exists (select 1 from public.biblioteca_pedidos_aquisicao pedido where pedido.id = pedido_id));

create or replace function public.biblioteca_pedido_aquisicao_criar(p_fornecedor_id uuid, p_observacao text default null)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid; v_numero text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_fornecedor_id is null or not exists (select 1 from public.biblioteca_fornecedores where id = p_fornecedor_id and ativo)
    or char_length(coalesce(p_observacao, '')) > 2000 then
    raise exception 'Dados do pedido inválidos' using errcode = '22023';
  end if;
  v_numero := 'BA-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.biblioteca_pedido_aquisicao_numero_seq')::text, 5, '0');
  insert into public.biblioteca_pedidos_aquisicao (numero, fornecedor_id, observacao, criado_por)
  values (v_numero, p_fornecedor_id, nullif(btrim(p_observacao), ''), auth.uid()) returning id into v_id;
  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, acao, realizado_por) values (v_id, 'criado', auth.uid());
  return v_id;
end;
$$;

create or replace function public.biblioteca_pedido_aquisicao_adicionar_item(
  p_pedido_id uuid, p_obra_id uuid, p_quantidade integer, p_preco_unitario numeric default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_item_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_quantidade not between 1 and 1000 or p_preco_unitario < 0
    or p_preco_unitario::text in ('NaN', 'Infinity', '-Infinity') then
    raise exception 'Quantidade ou preço inválido' using errcode = '22023';
  end if;
  perform 1 from public.biblioteca_pedidos_aquisicao where id = p_pedido_id and status = 'rascunho' for update;
  if not found then raise exception 'Pedido não encontrado ou não está em rascunho' using errcode = '22023'; end if;
  if not exists (select 1 from public.obras where id = p_obra_id and ativo) then raise exception 'Obra indisponível' using errcode = '22023'; end if;
  insert into public.biblioteca_itens_pedido_aquisicao (pedido_id, obra_id, quantidade_solicitada, preco_unitario)
  values (p_pedido_id, p_obra_id, p_quantidade, p_preco_unitario) returning id into v_item_id;
  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, item_id, acao, quantidade, realizado_por)
  values (p_pedido_id, v_item_id, 'item_adicionado', p_quantidade, auth.uid());
  return v_item_id;
end;
$$;

create or replace function public.biblioteca_pedido_aquisicao_transicionar(p_pedido_id uuid, p_acao text, p_motivo text default null)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_pedido public.biblioteca_pedidos_aquisicao%rowtype; v_status text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select * into v_pedido from public.biblioteca_pedidos_aquisicao where id = p_pedido_id for update;
  if not found then raise exception 'Pedido não encontrado' using errcode = '22023'; end if;
  if p_acao = 'solicitar' and v_pedido.status = 'rascunho' and exists (select 1 from public.biblioteca_itens_pedido_aquisicao where pedido_id = p_pedido_id) then
    v_status := 'solicitado';
    update public.biblioteca_pedidos_aquisicao set status = v_status, solicitado_por = auth.uid(), solicitado_em = now(), atualizado_em = now() where id = p_pedido_id;
  elsif p_acao = 'aprovar' and v_pedido.status = 'solicitado' then
    v_status := 'aprovado';
    update public.biblioteca_pedidos_aquisicao set status = v_status, aprovado_por = auth.uid(), aprovado_em = now(), atualizado_em = now() where id = p_pedido_id;
  elsif p_acao = 'cancelar' and v_pedido.status in ('rascunho', 'solicitado', 'aprovado', 'parcial')
    and char_length(btrim(coalesce(p_motivo, ''))) between 3 and 500 then
    v_status := 'cancelado';
    update public.biblioteca_pedidos_aquisicao set status = v_status, cancelado_por = auth.uid(), cancelado_em = now(), atualizado_em = now() where id = p_pedido_id;
  else
    raise exception 'Transição de pedido inválida' using errcode = '22023';
  end if;
  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, acao, motivo, realizado_por)
  values (p_pedido_id, case p_acao when 'solicitar' then 'solicitado' when 'aprovar' then 'aprovado' else p_acao end,
    nullif(btrim(p_motivo), ''), auth.uid());
  return v_status;
end;
$$;

create or replace function public.biblioteca_pedido_aquisicao_receber(p_item_id uuid, p_quantidade integer)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_item public.biblioteca_itens_pedido_aquisicao%rowtype; v_pedido public.biblioteca_pedidos_aquisicao%rowtype; v_novo_recebido integer; v_i integer; v_codigo text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_quantidade not between 1 and 1000 then raise exception 'Quantidade recebida inválida' using errcode = '22023'; end if;
  select * into v_item from public.biblioteca_itens_pedido_aquisicao where id = p_item_id for update;
  if not found then raise exception 'Item de pedido não encontrado' using errcode = '22023'; end if;
  select * into v_pedido from public.biblioteca_pedidos_aquisicao where id = v_item.pedido_id for update;
  if v_pedido.status not in ('aprovado', 'parcial') or v_item.quantidade_recebida + p_quantidade > v_item.quantidade_solicitada then
    raise exception 'Pedido sem aprovação ou quantidade recebida acima do saldo' using errcode = '22023';
  end if;
  for v_i in 1..p_quantidade loop
    v_codigo := v_pedido.numero || '-' || left(replace(v_item.id::text, '-', ''), 8) || '-' || lpad((v_item.quantidade_recebida + v_i)::text, 4, '0');
    insert into public.exemplares (obra_id, codigo, origem, situacao, fornecedor_id, numero_pedido, data_pedido, data_recebimento, preco_aquisicao)
    values (v_item.obra_id, v_codigo, 'aquisicao', 'disponivel', v_pedido.fornecedor_id, v_pedido.numero, v_pedido.solicitado_em::date, current_date, v_item.preco_unitario);
  end loop;
  update public.biblioteca_itens_pedido_aquisicao set quantidade_recebida = quantidade_recebida + p_quantidade where id = p_item_id
    returning quantidade_recebida into v_novo_recebido;
  update public.biblioteca_pedidos_aquisicao set status = case
    when not exists (select 1 from public.biblioteca_itens_pedido_aquisicao where pedido_id = v_pedido.id and quantidade_recebida < quantidade_solicitada) then 'recebido'
    else 'parcial' end, atualizado_em = now() where id = v_pedido.id returning status into v_pedido.status;
  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, item_id, acao, quantidade, realizado_por)
  values (v_pedido.id, p_item_id, 'recebido', p_quantidade, auth.uid());
  return v_novo_recebido;
end;
$$;

revoke all on function public.biblioteca_pedido_aquisicao_criar(uuid, text) from public, anon;
revoke all on function public.biblioteca_pedido_aquisicao_adicionar_item(uuid, uuid, integer, numeric) from public, anon;
revoke all on function public.biblioteca_pedido_aquisicao_transicionar(uuid, text, text) from public, anon;
revoke all on function public.biblioteca_pedido_aquisicao_receber(uuid, integer) from public, anon;
grant execute on function public.biblioteca_pedido_aquisicao_criar(uuid, text) to authenticated;
grant execute on function public.biblioteca_pedido_aquisicao_adicionar_item(uuid, uuid, integer, numeric) to authenticated;
grant execute on function public.biblioteca_pedido_aquisicao_transicionar(uuid, text, text) to authenticated;
grant execute on function public.biblioteca_pedido_aquisicao_receber(uuid, integer) to authenticated;

commit;
