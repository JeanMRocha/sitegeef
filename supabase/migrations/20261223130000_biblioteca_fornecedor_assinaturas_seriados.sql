begin;

insert into public.biblioteca_fornecedores (nome)
select distinct btrim(fornecedor)
from public.biblioteca_assinaturas_seriados
where nullif(btrim(fornecedor), '') is not null
on conflict (nome_normalizado) do nothing;

alter table public.biblioteca_assinaturas_seriados add column fornecedor_id uuid references public.biblioteca_fornecedores(id) on delete set null;
update public.biblioteca_assinaturas_seriados assinatura set fornecedor_id = fornecedor.id
from public.biblioteca_fornecedores fornecedor
where nullif(btrim(assinatura.fornecedor), '') is not null
  and lower(btrim(assinatura.fornecedor)) = fornecedor.nome_normalizado;
create index biblioteca_assinaturas_seriados_fornecedor_idx on public.biblioteca_assinaturas_seriados (fornecedor_id);

create function public.biblioteca_sync_subscription_supplier()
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
create trigger biblioteca_assinaturas_seriados_sync_supplier
before insert or update of fornecedor, fornecedor_id on public.biblioteca_assinaturas_seriados
for each row execute function public.biblioteca_sync_subscription_supplier();
revoke all on function public.biblioteca_sync_subscription_supplier() from public, anon, authenticated;

commit;
