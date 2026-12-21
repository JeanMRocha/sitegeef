begin;

create or replace function public.store_receive_pending_sale(p_movimento_id uuid, p_forma_pagamento text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_movimento public.movimentos_livraria%rowtype;
  v_titulo text;
begin
  if not public.can_access_library_module('livraria') then
    raise insufficient_privilege using message = 'Acesso ao módulo Livraria necessário.';
  end if;
  if nullif(trim(p_forma_pagamento), '') is null then
    raise check_violation using message = 'Informe a forma de pagamento recebida.';
  end if;
  select * into v_movimento from public.movimentos_livraria where id = p_movimento_id for update;
  if not found or v_movimento.tipo is distinct from 'venda' then
    raise check_violation using message = 'Venda não encontrada.';
  end if;
  if v_movimento.status_pagamento = 'pago' then
    return exists (
      select 1 from public.movimentos_financeiros
      where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria' and origem_id = v_movimento.id
    );
  end if;
  if v_movimento.status_pagamento is distinct from 'pendente' or coalesce(v_movimento.valor_total, 0) <= 0 then
    raise check_violation using message = 'Somente vendas pendentes com valor positivo podem ser recebidas.';
  end if;

  update public.movimentos_livraria
    set status_pagamento = 'pago', forma_pagamento = trim(p_forma_pagamento)
    where id = v_movimento.id;
  select titulo into v_titulo from public.produtos_livraria where id = v_movimento.produto_id;
  insert into public.movimentos_financeiros (
    tipo, categoria, descricao, valor, data, pessoa_id, lancado_por,
    origem_modulo, origem_tipo, origem_id
  ) values (
    'entrada', 'venda_livraria', 'Venda de livro: ' || coalesce(v_titulo, 'produto'),
    v_movimento.valor_total, current_date, v_movimento.pessoa_id, auth.uid(),
    'livraria', 'movimento_livraria', v_movimento.id
  ) on conflict (origem_modulo, origem_tipo, origem_id) where origem_id is not null do nothing;
  return true;
end;
$$;

revoke all on function public.store_receive_pending_sale(uuid, text) from public, anon;
grant execute on function public.store_receive_pending_sale(uuid, text) to authenticated;

commit;
