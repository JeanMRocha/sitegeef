begin;

insert into public.rbac_permissions (permission_key, nome, modulo)
values ('pode_aprovar_aquisicoes_biblioteca', 'Aprovar aquisições da Biblioteca', 'biblioteca')
on conflict (permission_key) do update
set nome = excluded.nome, modulo = excluded.modulo;

create or replace function public.biblioteca_pedido_aquisicao_transicionar(
  p_pedido_id uuid,
  p_acao text,
  p_motivo text default null
)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pedido public.biblioteca_pedidos_aquisicao%rowtype;
  v_status text;
  v_minimo_cotacoes integer;
  v_cotacoes_validas integer;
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
