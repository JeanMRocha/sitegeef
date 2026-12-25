begin;

alter table public.biblioteca_configuracoes
  add column if not exists minimo_cotacoes_aquisicao integer not null default 0
  check (minimo_cotacoes_aquisicao between 0 and 100);

create or replace function public.biblioteca_definir_minimo_cotacoes_aquisicao(p_minimo integer)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_minimo is null or p_minimo not between 0 and 100 then
    raise exception 'O mínimo de cotações deve estar entre 0 e 100' using errcode = '22023';
  end if;
  update public.biblioteca_configuracoes
  set minimo_cotacoes_aquisicao = p_minimo,
      atualizado_por = auth.uid(),
      atualizado_em = now()
  where id is true;
  if not found then raise exception 'Configuração da Biblioteca não encontrada' using errcode = '22023'; end if;
  return p_minimo;
end;
$$;

create or replace function public.biblioteca_pedido_aquisicao_transicionar(p_pedido_id uuid, p_acao text, p_motivo text default null)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pedido public.biblioteca_pedidos_aquisicao%rowtype;
  v_status text;
  v_minimo_cotacoes integer;
  v_cotacoes_validas integer;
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
    select coalesce(minimo_cotacoes_aquisicao, 0) into v_minimo_cotacoes
    from public.biblioteca_configuracoes where id is true for share;
    v_minimo_cotacoes := coalesce(v_minimo_cotacoes, 0);
    if v_minimo_cotacoes > 0 then
      select count(distinct cotacao.fornecedor_id)::integer into v_cotacoes_validas
      from public.biblioteca_cotacoes_aquisicao cotacao
      where cotacao.pedido_id = p_pedido_id
        and (cotacao.validade is null or cotacao.validade >= current_date)
        and (select count(*) from public.biblioteca_itens_cotacao_aquisicao linha where linha.cotacao_id = cotacao.id)
          = (select count(*) from public.biblioteca_itens_pedido_aquisicao item where item.pedido_id = p_pedido_id)
        and not exists (
          select 1 from public.biblioteca_itens_pedido_aquisicao item
          where item.pedido_id = p_pedido_id
            and not exists (
              select 1 from public.biblioteca_itens_cotacao_aquisicao linha
              where linha.cotacao_id = cotacao.id and linha.item_pedido_id = item.id
            )
        );
      if v_cotacoes_validas < v_minimo_cotacoes then
        raise exception 'O pedido exige pelo menos % cotações completas e válidas de fornecedores distintos; há %',
          v_minimo_cotacoes, v_cotacoes_validas using errcode = '23514';
      end if;
    end if;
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

revoke all on function public.biblioteca_definir_minimo_cotacoes_aquisicao(integer) from public, anon;
grant execute on function public.biblioteca_definir_minimo_cotacoes_aquisicao(integer) to authenticated;
revoke all on function public.biblioteca_pedido_aquisicao_transicionar(uuid, text, text) from public, anon;
grant execute on function public.biblioteca_pedido_aquisicao_transicionar(uuid, text, text) to authenticated;

commit;
