begin;

create table public.biblioteca_aquisicao_alcadas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  limite_maximo numeric(14,2) not null check (limite_maximo between 0.01 and 999999999999.99),
  permission_key text not null unique,
  ativo boolean not null default true,
  criado_por uuid not null references auth.users(id),
  atualizado_por uuid not null references auth.users(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create unique index biblioteca_aquisicao_alcadas_limite_ativo_uniq
  on public.biblioteca_aquisicao_alcadas (limite_maximo) where ativo;
create index biblioteca_aquisicao_alcadas_ativas_limite_idx
  on public.biblioteca_aquisicao_alcadas (limite_maximo, id) where ativo;

create table public.biblioteca_aquisicao_alcadas_eventos (
  id bigint generated always as identity primary key,
  alcada_id uuid not null references public.biblioteca_aquisicao_alcadas(id) on delete restrict,
  acao text not null check (acao in ('criada', 'alterada', 'desativada')),
  estado_anterior jsonb,
  estado_novo jsonb not null,
  realizado_por uuid not null references auth.users(id),
  realizado_em timestamptz not null default now()
);

create index biblioteca_aquisicao_alcadas_eventos_idx
  on public.biblioteca_aquisicao_alcadas_eventos (alcada_id, realizado_em desc, id desc);

alter table public.biblioteca_aquisicao_alcadas enable row level security;
alter table public.biblioteca_aquisicao_alcadas_eventos enable row level security;
revoke all on public.biblioteca_aquisicao_alcadas, public.biblioteca_aquisicao_alcadas_eventos from anon, authenticated;
grant select on public.biblioteca_aquisicao_alcadas to authenticated;
grant select on public.biblioteca_aquisicao_alcadas_eventos to authenticated;
create policy biblioteca_aquisicao_alcadas_consulta
  on public.biblioteca_aquisicao_alcadas for select to authenticated
  using (public.has_system_permission('pode_biblioteca_consultar') or public.can_manage_rbac());
create policy biblioteca_aquisicao_alcadas_eventos_admin
  on public.biblioteca_aquisicao_alcadas_eventos for select to authenticated
  using (public.can_manage_rbac());

create or replace function public.biblioteca_aquisicao_alcada_salvar(
  p_alcada_id uuid, p_nome text, p_limite_maximo numeric
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_id uuid := coalesce(p_alcada_id, gen_random_uuid());
  v_key text;
  v_anterior jsonb;
  v_acao text;
  v_nome text := btrim(coalesce(p_nome, ''));
begin
  if auth.uid() is null or not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente a administração de usuários pode configurar alçadas.';
  end if;
  if char_length(v_nome) not between 2 and 120 or p_limite_maximo is null
    or p_limite_maximo::text in ('NaN', 'Infinity', '-Infinity')
    or p_limite_maximo not between 0.01 and 999999999999.99 then
    raise check_violation using message = 'Informe o nome da alçada e um limite entre R$ 0,01 e R$ 999.999.999.999,99.';
  end if;

  select to_jsonb(alcada) into v_anterior
  from public.biblioteca_aquisicao_alcadas alcada where alcada.id = v_id for update;
  if p_alcada_id is not null and v_anterior is null then
    raise no_data_found using message = 'Alçada de aquisição não encontrada.';
  end if;
  v_key := coalesce(v_anterior->>'permission_key', 'pode_aprovar_aquisicoes_alcada_' || replace(v_id::text, '-', ''));
  v_acao := case when v_anterior is null then 'criada' else 'alterada' end;

  insert into public.rbac_permissions (permission_key, nome, modulo)
  values (v_key, 'Aprovar aquisições · ' || v_nome || ' · até R$ ' || to_char(p_limite_maximo, 'FM999G999G999G990D00'), 'biblioteca')
  on conflict (permission_key) do update set
    nome = excluded.nome,
    modulo = excluded.modulo;

  insert into public.biblioteca_aquisicao_alcadas (
    id, nome, limite_maximo, permission_key, ativo, criado_por, atualizado_por
  ) values (
    v_id, v_nome, p_limite_maximo, v_key, true, auth.uid(), auth.uid()
  ) on conflict (id) do update set
    nome = excluded.nome,
    limite_maximo = excluded.limite_maximo,
    ativo = true,
    atualizado_por = auth.uid(),
    atualizado_em = now();

  insert into public.biblioteca_aquisicao_alcadas_eventos
    (alcada_id, acao, estado_anterior, estado_novo, realizado_por)
  values (
    v_id, v_acao, v_anterior,
    jsonb_build_object('nome', v_nome, 'limite_maximo', p_limite_maximo, 'permission_key', v_key, 'ativo', true),
    auth.uid()
  );
  return v_id;
end;
$$;

create or replace function public.biblioteca_aquisicao_alcada_desativar(p_alcada_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_alcada public.biblioteca_aquisicao_alcadas%rowtype;
begin
  if auth.uid() is null or not public.can_manage_rbac() then
    raise insufficient_privilege using message = 'Somente a administração de usuários pode configurar alçadas.';
  end if;
  select * into v_alcada from public.biblioteca_aquisicao_alcadas where id = p_alcada_id for update;
  if not found or not v_alcada.ativo then return false; end if;
  update public.biblioteca_aquisicao_alcadas
    set ativo = false, atualizado_por = auth.uid(), atualizado_em = now()
    where id = p_alcada_id;
  insert into public.biblioteca_aquisicao_alcadas_eventos
    (alcada_id, acao, estado_anterior, estado_novo, realizado_por)
  values (
    p_alcada_id, 'desativada', to_jsonb(v_alcada),
    jsonb_build_object('nome', v_alcada.nome, 'limite_maximo', v_alcada.limite_maximo,
      'permission_key', v_alcada.permission_key, 'ativo', false), auth.uid()
  );
  return true;
end;
$$;

revoke all on function public.biblioteca_aquisicao_alcada_salvar(uuid, text, numeric) from public, anon;
revoke all on function public.biblioteca_aquisicao_alcada_desativar(uuid) from public, anon;
grant execute on function public.biblioteca_aquisicao_alcada_salvar(uuid, text, numeric) to authenticated;
grant execute on function public.biblioteca_aquisicao_alcada_desativar(uuid) to authenticated;

create or replace function public.biblioteca_pedido_aquisicao_transicionar(
  p_pedido_id uuid, p_acao text, p_motivo text default null
)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pedido public.biblioteca_pedidos_aquisicao%rowtype;
  v_status text;
  v_minimo_cotacoes integer;
  v_cotacoes_validas integer;
  v_alcadas_ativas integer;
  v_total numeric(16,2);
  v_preco_incompleto boolean;
  v_frete numeric(12,2);
  v_alcada public.biblioteca_aquisicao_alcadas%rowtype;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Sessão autenticada necessária.';
  end if;
  if p_acao = 'aprovar' then
    if not public.has_system_permission('pode_aprovar_aquisicoes_biblioteca') then
      raise insufficient_privilege using message = 'Permissão para aprovar aquisições da Biblioteca necessária.';
    end if;
  elsif not public.has_system_permission('pode_biblioteca_operar') then
    raise insufficient_privilege using message = 'Permissão de operação da Biblioteca necessária.';
  end if;

  select * into v_pedido
  from public.biblioteca_pedidos_aquisicao
  where id = p_pedido_id
  for update;
  if not found then raise exception 'Pedido não encontrado' using errcode = '22023'; end if;

  if p_acao = 'solicitar' and v_pedido.status = 'rascunho'
    and exists (select 1 from public.biblioteca_itens_pedido_aquisicao where pedido_id = p_pedido_id) then
    v_status := 'solicitado';
    update public.biblioteca_pedidos_aquisicao
    set status = v_status, solicitado_por = auth.uid(), solicitado_em = now(), atualizado_em = now()
    where id = p_pedido_id;
  elsif p_acao = 'aprovar' and v_pedido.status = 'solicitado' then
    select coalesce(minimo_cotacoes_aquisicao, 0) into v_minimo_cotacoes
    from public.biblioteca_configuracoes where id is true for share;
    v_minimo_cotacoes := coalesce(v_minimo_cotacoes, 0);
    if v_minimo_cotacoes > 0 then
      select count(distinct quote.fornecedor_id)::integer into v_cotacoes_validas
      from public.biblioteca_cotacoes_aquisicao quote
      where quote.pedido_id = p_pedido_id
        and (quote.validade is null or quote.validade >= current_date)
        and (select count(*) from public.biblioteca_itens_cotacao_aquisicao line where line.cotacao_id = quote.id)
          = (select count(*) from public.biblioteca_itens_pedido_aquisicao item where item.pedido_id = p_pedido_id)
        and not exists (
          select 1 from public.biblioteca_itens_pedido_aquisicao item
          where item.pedido_id = p_pedido_id
            and not exists (
              select 1 from public.biblioteca_itens_cotacao_aquisicao line
              where line.cotacao_id = quote.id and line.item_pedido_id = item.id
            )
        );
      if v_cotacoes_validas < v_minimo_cotacoes then
        raise exception 'O pedido exige pelo menos % cotações completas e válidas de fornecedores distintos; há %',
          v_minimo_cotacoes, v_cotacoes_validas using errcode = '23514';
      end if;
    end if;

    select count(*) into v_alcadas_ativas from public.biblioteca_aquisicao_alcadas where ativo;
    if v_alcadas_ativas > 0 then
      select coalesce(bool_or(item.preco_unitario is null), false),
        coalesce(sum(item.preco_unitario * item.quantidade_solicitada), 0)
      into v_preco_incompleto, v_total
      from public.biblioteca_itens_pedido_aquisicao item where item.pedido_id = p_pedido_id;
      if v_preco_incompleto then
        raise check_violation using message = 'Informe preço para todos os itens antes de aprovar por alçada.';
      end if;
      select coalesce(quote.frete, 0) into v_frete
      from public.biblioteca_cotacoes_aquisicao quote
      where quote.pedido_id = p_pedido_id and quote.selecionada
      limit 1;
      v_total := v_total + coalesce(v_frete, 0);
      select * into v_alcada
      from public.biblioteca_aquisicao_alcadas alcada
      where alcada.ativo and alcada.limite_maximo >= v_total
      order by alcada.limite_maximo, alcada.id
      limit 1;
      if not found then
        raise check_violation using message = 'Nenhuma alçada ativa cobre o valor total deste pedido.';
      end if;
      if not public.has_system_permission(v_alcada.permission_key) then
        raise insufficient_privilege using message = 'Permissão da alçada de aprovação necessária: ' || v_alcada.nome || '.';
      end if;
    end if;
    v_status := 'aprovado';
    update public.biblioteca_pedidos_aquisicao
    set status = v_status, aprovado_por = auth.uid(), aprovado_em = now(), atualizado_em = now()
    where id = p_pedido_id;
  elsif p_acao = 'cancelar' and v_pedido.status in ('rascunho', 'solicitado', 'aprovado', 'parcial')
    and char_length(btrim(coalesce(p_motivo, ''))) between 3 and 500 then
    v_status := 'cancelado';
    update public.biblioteca_pedidos_aquisicao
    set status = v_status, cancelado_por = auth.uid(), cancelado_em = now(), atualizado_em = now()
    where id = p_pedido_id;
  else
    raise exception 'Transição de pedido inválida' using errcode = '22023';
  end if;

  insert into public.biblioteca_pedido_aquisicao_eventos (pedido_id, acao, motivo, realizado_por)
  values (
    p_pedido_id,
    case p_acao when 'solicitar' then 'solicitado' when 'aprovar' then 'aprovado' else p_acao end,
    nullif(btrim(p_motivo), ''),
    auth.uid()
  );
  return v_status;
end;
$$;

revoke all on function public.biblioteca_pedido_aquisicao_transicionar(uuid, text, text) from public, anon;
grant execute on function public.biblioteca_pedido_aquisicao_transicionar(uuid, text, text) to authenticated;

commit;
