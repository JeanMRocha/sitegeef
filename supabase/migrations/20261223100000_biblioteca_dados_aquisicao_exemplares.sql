begin;

alter table public.exemplares
  add column fornecedor text check (fornecedor is null or char_length(btrim(fornecedor)) <= 200),
  add column numero_pedido text check (numero_pedido is null or char_length(btrim(numero_pedido)) <= 80),
  add column data_pedido date,
  add column data_recebimento date,
  add column numero_fatura text check (numero_fatura is null or char_length(btrim(numero_fatura)) <= 100),
  add column data_fatura date,
  add column preco_aquisicao numeric(12,2) check (preco_aquisicao is null or preco_aquisicao between 0 and 9999999999.99),
  add constraint exemplares_aquisicao_datas_check check (data_pedido is null or data_recebimento is null or data_recebimento >= data_pedido);

create function public.biblioteca_guard_copy_acquisition()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is not null and not public.can_access_library_module('biblioteca') and (
    (tg_op = 'INSERT' and (new.fornecedor is not null or new.numero_pedido is not null or new.data_pedido is not null or new.data_recebimento is not null or new.numero_fatura is not null or new.data_fatura is not null or new.preco_aquisicao is not null))
    or (tg_op = 'UPDATE' and (
      new.fornecedor is distinct from old.fornecedor
      or new.numero_pedido is distinct from old.numero_pedido
      or new.data_pedido is distinct from old.data_pedido
      or new.data_recebimento is distinct from old.data_recebimento
      or new.numero_fatura is distinct from old.numero_fatura
      or new.data_fatura is distinct from old.data_fatura
      or new.preco_aquisicao is distinct from old.preco_aquisicao
    ))
  ) then
    raise insufficient_privilege using message = 'Apenas a Biblioteca pode alterar os dados de aquisição dos exemplares.';
  end if;
  return new;
end;
$$;

create trigger exemplares_guard_copy_acquisition
before insert or update of fornecedor, numero_pedido, data_pedido, data_recebimento, numero_fatura, data_fatura, preco_aquisicao
on public.exemplares for each row execute function public.biblioteca_guard_copy_acquisition();
revoke all on function public.biblioteca_guard_copy_acquisition() from public, anon, authenticated;

commit;
