begin;

create table public.biblioteca_fornecedores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 200),
  nome_normalizado text generated always as (lower(btrim(nome))) stored,
  descricao text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (nome_normalizado)
);

insert into public.biblioteca_fornecedores (nome)
select distinct btrim(fornecedor)
from public.exemplares
where nullif(btrim(fornecedor), '') is not null
on conflict (nome_normalizado) do nothing;

alter table public.exemplares add column fornecedor_id uuid references public.biblioteca_fornecedores(id) on delete set null;
update public.exemplares exemplar set fornecedor_id = fornecedor.id
from public.biblioteca_fornecedores fornecedor
where nullif(btrim(exemplar.fornecedor), '') is not null
  and lower(btrim(exemplar.fornecedor)) = fornecedor.nome_normalizado;
create index exemplares_fornecedor_idx on public.exemplares (fornecedor_id);

alter table public.biblioteca_fornecedores enable row level security;
revoke all on public.biblioteca_fornecedores from anon, authenticated;
grant select, insert, update, delete on public.biblioteca_fornecedores to authenticated;
create policy biblioteca_fornecedores_staff_select on public.biblioteca_fornecedores for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy biblioteca_fornecedores_library_insert on public.biblioteca_fornecedores for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy biblioteca_fornecedores_library_update on public.biblioteca_fornecedores for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy biblioteca_fornecedores_library_delete on public.biblioteca_fornecedores for delete to authenticated
  using (public.can_access_library_module('biblioteca'));

create or replace function public.biblioteca_guard_copy_acquisition()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is not null and not public.can_access_library_module('biblioteca') and (
    (tg_op = 'INSERT' and (new.fornecedor is not null or new.fornecedor_id is not null or new.numero_pedido is not null or new.data_pedido is not null or new.data_recebimento is not null or new.numero_fatura is not null or new.data_fatura is not null or new.preco_aquisicao is not null))
    or (tg_op = 'UPDATE' and (
      new.fornecedor is distinct from old.fornecedor
      or new.fornecedor_id is distinct from old.fornecedor_id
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
drop trigger exemplares_guard_copy_acquisition on public.exemplares;
create trigger exemplares_guard_copy_acquisition
before insert or update of fornecedor, fornecedor_id, numero_pedido, data_pedido, data_recebimento, numero_fatura, data_fatura, preco_aquisicao
on public.exemplares for each row execute function public.biblioteca_guard_copy_acquisition();

create function public.biblioteca_sync_copy_supplier()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_supplier_id uuid; v_supplier_name text;
begin
  if tg_op = 'UPDATE' and new.fornecedor is distinct from old.fornecedor and new.fornecedor_id is not distinct from old.fornecedor_id then
    new.fornecedor_id := null;
  end if;
  if new.fornecedor_id is not null then
    select nome into v_supplier_name from public.biblioteca_fornecedores where id = new.fornecedor_id;
    if v_supplier_name is null then raise exception 'Fornecedor indisponível.' using errcode = '22023'; end if;
    new.fornecedor := v_supplier_name;
  elsif nullif(btrim(new.fornecedor), '') is not null then
    insert into public.biblioteca_fornecedores (nome) values (btrim(new.fornecedor))
      on conflict (nome_normalizado) do nothing;
    select id, nome into v_supplier_id, v_supplier_name
    from public.biblioteca_fornecedores where nome_normalizado = lower(btrim(new.fornecedor));
    new.fornecedor_id := v_supplier_id;
    new.fornecedor := v_supplier_name;
  else
    new.fornecedor := null;
    new.fornecedor_id := null;
  end if;
  return new;
end;
$$;
create trigger exemplares_sync_acquisition_supplier
before insert or update of fornecedor, fornecedor_id on public.exemplares
for each row execute function public.biblioteca_sync_copy_supplier();
revoke all on function public.biblioteca_sync_copy_supplier() from public, anon, authenticated;

commit;
