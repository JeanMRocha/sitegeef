begin;

alter table public.biblioteca_pedido_aquisicao_eventos
  drop constraint biblioteca_pedido_aquisicao_eventos_acao_check;
alter table public.biblioteca_pedido_aquisicao_eventos
  add constraint biblioteca_pedido_aquisicao_eventos_acao_check
  check (acao in ('criado', 'item_adicionado', 'solicitado', 'aprovado', 'recebido', 'cancelado', 'cotacao_registrada', 'cotacao_selecionada'));

create table public.biblioteca_cotacoes_aquisicao (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.biblioteca_pedidos_aquisicao(id) on delete restrict,
  fornecedor_id uuid not null references public.biblioteca_fornecedores(id) on delete restrict,
  validade date,
  frete numeric(12,2) not null default 0 check (frete >= 0),
  observacao text check (observacao is null or char_length(observacao) <= 2000),
  selecionada boolean not null default false,
  registrada_por uuid not null references auth.users(id),
  registrada_em timestamptz not null default now(),
  selecionada_por uuid references auth.users(id),
  selecionada_em timestamptz,
  constraint biblioteca_cotacoes_aquisicao_selecao_consistente check (
    (selecionada and selecionada_por is not null and selecionada_em is not null)
    or (not selecionada and selecionada_por is null and selecionada_em is null)
  )
);

create unique index biblioteca_cotacoes_aquisicao_uma_selecionada_idx
  on public.biblioteca_cotacoes_aquisicao (pedido_id) where selecionada;
create index biblioteca_cotacoes_aquisicao_pedido_idx
  on public.biblioteca_cotacoes_aquisicao (pedido_id, registrada_em desc);

create table public.biblioteca_itens_cotacao_aquisicao (
  cotacao_id uuid not null references public.biblioteca_cotacoes_aquisicao(id) on delete restrict,
  item_pedido_id uuid not null references public.biblioteca_itens_pedido_aquisicao(id) on delete restrict,
  preco_unitario numeric(12,2) not null check (preco_unitario >= 0),
  primary key (cotacao_id, item_pedido_id)
);

alter table public.biblioteca_cotacoes_aquisicao enable row level security;
alter table public.biblioteca_itens_cotacao_aquisicao enable row level security;
revoke all on public.biblioteca_cotacoes_aquisicao, public.biblioteca_itens_cotacao_aquisicao from anon, authenticated;
grant select on public.biblioteca_cotacoes_aquisicao, public.biblioteca_itens_cotacao_aquisicao to authenticated;
create policy biblioteca_cotacoes_aquisicao_biblioteca_read on public.biblioteca_cotacoes_aquisicao for select to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy biblioteca_itens_cotacao_aquisicao_biblioteca_read on public.biblioteca_itens_cotacao_aquisicao for select to authenticated
  using (exists (
    select 1 from public.biblioteca_cotacoes_aquisicao cotacao
    where cotacao.id = cotacao_id and public.can_access_library_module('biblioteca')
  ));

create or replace function public.biblioteca_pedido_aquisicao_registrar_cotacao(
  p_pedido_id uuid,
  p_fornecedor_id uuid,
  p_validade date,
  p_frete numeric,
  p_observacao text,
  p_itens jsonb
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_cotacao_id uuid; v_count integer; v_expected integer;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_pedido_id is null or p_fornecedor_id is null or p_itens is null
    or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 500
    or p_frete is null or p_frete < 0 or p_frete::text in ('NaN', 'Infinity', '-Infinity')
    or char_length(coalesce(p_observacao, '')) > 2000
    or (p_validade is not null and p_validade < current_date) then
    raise exception 'Dados da cotação inválidos' using errcode = '22023';
  end if;
  perform 1 from public.biblioteca_pedidos_aquisicao where id = p_pedido_id and status in ('rascunho', 'solicitado') for update;
  if not found then raise exception 'Pedido não encontrado ou fora do período de cotação' using errcode = '22023'; end if;
  if not exists (select 1 from public.biblioteca_fornecedores where id = p_fornecedor_id and ativo) then
    raise exception 'Fornecedor da cotação inválido ou inativo' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_itens) linha
    where jsonb_typeof(linha) <> 'object'
      or coalesce(linha->>'item_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      or coalesce(linha->>'preco_unitario', '') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$'
  ) then raise exception 'Itens e preços da cotação inválidos' using errcode = '22023'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_itens) linha group by linha->>'item_id' having count(*) > 1
  ) then raise exception 'A cotação não pode repetir um item' using errcode = '22023'; end if;
  select count(*) into v_expected from public.biblioteca_itens_pedido_aquisicao where pedido_id = p_pedido_id;
  select count(*) into v_count from jsonb_array_elements(p_itens);
  if v_count <> v_expected or exists (
    select 1 from jsonb_array_elements(p_itens) linha
    left join public.biblioteca_itens_pedido_aquisicao item
      on item.id = (linha->>'item_id')::uuid and item.pedido_id = p_pedido_id
    where item.id is null
  ) then raise exception 'A cotação deve informar um preço para cada item do pedido' using errcode = '22023'; end if;

  insert into public.biblioteca_cotacoes_aquisicao (pedido_id, fornecedor_id, validade, frete, observacao, registrada_por)
  values (p_pedido_id, p_fornecedor_id, p_validade, p_frete, nullif(btrim(p_observacao), ''), auth.uid()) returning id into v_cotacao_id;
  insert into public.biblioteca_itens_cotacao_aquisicao (cotacao_id, item_pedido_id, preco_unitario)
  select v_cotacao_id, (linha->>'item_id')::uuid, (linha->>'preco_unitario')::numeric
  from jsonb_array_elements(p_itens) linha;
  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, acao, motivo, realizado_por)
  values (p_pedido_id, 'cotacao_registrada', 'Cotação registrada: ' || v_cotacao_id::text, auth.uid());
  return v_cotacao_id;
end;
$$;

create or replace function public.biblioteca_pedido_aquisicao_selecionar_cotacao(p_cotacao_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_cotacao public.biblioteca_cotacoes_aquisicao%rowtype; v_status text; v_pedido_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select pedido_id into v_pedido_id from public.biblioteca_cotacoes_aquisicao where id = p_cotacao_id;
  if not found then raise exception 'Cotação não encontrada' using errcode = '22023'; end if;
  select status into v_status from public.biblioteca_pedidos_aquisicao where id = v_pedido_id for update;
  select * into v_cotacao from public.biblioteca_cotacoes_aquisicao where id = p_cotacao_id for update;
  if not found then raise exception 'Cotação não encontrada' using errcode = '22023'; end if;
  if v_status not in ('rascunho', 'solicitado') or (v_cotacao.validade is not null and v_cotacao.validade < current_date)
    or (select count(*) from public.biblioteca_itens_cotacao_aquisicao where cotacao_id = v_cotacao.id)
      <> (select count(*) from public.biblioteca_itens_pedido_aquisicao where pedido_id = v_cotacao.pedido_id) then
    raise exception 'Cotação vencida, incompleta ou pedido fora do período de escolha' using errcode = '22023';
  end if;
  update public.biblioteca_cotacoes_aquisicao set selecionada = false, selecionada_por = null, selecionada_em = null
    where pedido_id = v_cotacao.pedido_id and selecionada;
  update public.biblioteca_cotacoes_aquisicao set selecionada = true, selecionada_por = auth.uid(), selecionada_em = now()
    where id = v_cotacao.id;
  update public.biblioteca_pedidos_aquisicao set fornecedor_id = v_cotacao.fornecedor_id, atualizado_em = now()
    where id = v_cotacao.pedido_id;
  update public.biblioteca_itens_pedido_aquisicao item set preco_unitario = cotacao_item.preco_unitario
    from public.biblioteca_itens_cotacao_aquisicao cotacao_item
    where cotacao_item.cotacao_id = v_cotacao.id and cotacao_item.item_pedido_id = item.id;
  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, acao, motivo, realizado_por)
  values (v_cotacao.pedido_id, 'cotacao_selecionada', 'Cotação selecionada: ' || v_cotacao.id::text, auth.uid());
  return true;
end;
$$;

revoke all on function public.biblioteca_pedido_aquisicao_registrar_cotacao(uuid, uuid, date, numeric, text, jsonb) from public, anon;
revoke all on function public.biblioteca_pedido_aquisicao_selecionar_cotacao(uuid) from public, anon;
grant execute on function public.biblioteca_pedido_aquisicao_registrar_cotacao(uuid, uuid, date, numeric, text, jsonb) to authenticated;

create or replace function public.biblioteca_pedido_aquisicao_exigir_cotacao_selecionada()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'aprovado' and old.status is distinct from new.status
    and exists (select 1 from public.biblioteca_cotacoes_aquisicao where pedido_id = new.id)
    and not exists (select 1 from public.biblioteca_cotacoes_aquisicao where pedido_id = new.id and selecionada) then
    raise exception 'Selecione uma cotação antes de aprovar o pedido' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger biblioteca_pedido_aquisicao_cotacao_selecionada
before update of status on public.biblioteca_pedidos_aquisicao
for each row execute function public.biblioteca_pedido_aquisicao_exigir_cotacao_selecionada();
revoke all on function public.biblioteca_pedido_aquisicao_exigir_cotacao_selecionada() from public, anon, authenticated;
grant execute on function public.biblioteca_pedido_aquisicao_selecionar_cotacao(uuid) to authenticated;

commit;
