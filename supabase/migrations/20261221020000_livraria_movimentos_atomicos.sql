begin;

create or replace function public.store_register_movement(
  p_produto_id uuid,
  p_pessoa_id uuid,
  p_tipo text,
  p_quantidade integer,
  p_valor_unit numeric default null,
  p_valor_total numeric default null,
  p_forma_pagamento text default null,
  p_status_pagamento text default null,
  p_observacao text default null
)
returns public.movimentos_livraria
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_produto public.produtos_livraria%rowtype;
  v_movimento public.movimentos_livraria%rowtype;
  v_valor_unit numeric(10,2);
  v_valor_total numeric(10,2);
  v_novo_estoque integer;
  v_delta integer;
begin
  if not public.can_access_library_module('livraria') then
    raise insufficient_privilege using message = 'Acesso ao módulo Livraria necessário.';
  end if;
  if p_quantidade is null or p_quantidade <= 0 then
    raise check_violation using message = 'A quantidade deve ser maior que zero.';
  end if;
  if p_tipo is null or p_tipo not in ('venda', 'doacao_recebida', 'doacao_realizada', 'entrada', 'baixa_perda', 'baixa_dano', 'transferencia_biblioteca') then
    raise check_violation using message = 'Tipo de movimento inválido.';
  end if;
  if p_forma_pagamento is not null and p_forma_pagamento not in ('dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'cheque', 'transferencia') then
    raise check_violation using message = 'Forma de pagamento inválida.';
  end if;
  if p_status_pagamento is not null and p_status_pagamento not in ('pendente', 'pago', 'parcial') then
    raise check_violation using message = 'Status de pagamento inválido.';
  end if;

  select * into v_produto
    from public.produtos_livraria
    where id = p_produto_id
    for update;
  if not found or v_produto.ativo is distinct from true then
    raise check_violation using message = 'Produto não existe ou está inativo.';
  end if;

  v_valor_unit := coalesce(p_valor_unit, v_produto.valor_venda, p_valor_total / p_quantidade);
  if v_valor_unit is not null and v_valor_unit < 0 then
    raise check_violation using message = 'O valor unitário não pode ser negativo.';
  end if;
  if p_valor_total is not null and p_valor_total < 0 then
    raise check_violation using message = 'O valor total não pode ser negativo.';
  end if;
  v_valor_total := case when v_valor_unit is null then null else round(v_valor_unit * p_quantidade, 2) end;

  v_delta := case
    when p_tipo in ('venda', 'doacao_realizada', 'baixa_perda', 'baixa_dano', 'transferencia_biblioteca') then -p_quantidade
    else p_quantidade
  end;
  v_novo_estoque := coalesce(v_produto.qtd_estoque, 0) + v_delta;
  if v_novo_estoque < 0 then
    raise check_violation using message = 'Estoque insuficiente para este movimento.';
  end if;

  insert into public.movimentos_livraria (
    produto_id, pessoa_id, tipo, quantidade, valor_unit, valor_total,
    forma_pagamento, status_pagamento, observacao
  ) values (
    p_produto_id, p_pessoa_id, p_tipo, p_quantidade, v_valor_unit, v_valor_total,
    p_forma_pagamento, p_status_pagamento, nullif(trim(p_observacao), '')
  ) returning * into v_movimento;

  update public.produtos_livraria
    set qtd_estoque = v_novo_estoque,
        status = case when v_novo_estoque = 0 then 'indisponivel' else 'disponivel' end
    where id = p_produto_id;

  return v_movimento;
end;
$$;

revoke all on function public.store_register_movement(uuid, uuid, text, integer, numeric, numeric, text, text, text) from public, anon;
grant execute on function public.store_register_movement(uuid, uuid, text, integer, numeric, numeric, text, text, text) to authenticated;

commit;
