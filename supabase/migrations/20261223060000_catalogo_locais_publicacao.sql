begin;

create table public.catalogo_locais_publicacao (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 160),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.catalogo_livros
  add column local_publicacao text,
  add column local_publicacao_id uuid references public.catalogo_locais_publicacao(id) on delete set null;
create index catalogo_livros_local_publicacao_idx on public.catalogo_livros(local_publicacao_id);

create function public.catalog_sync_publication_place()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if nullif(btrim(new.local_publicacao), '') is null then
    new.local_publicacao_id := null;
    return new;
  end if;
  if char_length(btrim(new.local_publicacao)) > 160 then
    raise check_violation using message = 'Local de publicação deve ter até 160 caracteres.';
  end if;
  insert into public.catalogo_locais_publicacao(nome)
  values (btrim(new.local_publicacao)) on conflict (nome_normalizado) do nothing;
  select id into new.local_publicacao_id from public.catalogo_locais_publicacao
  where nome_normalizado = lower(btrim(new.local_publicacao));
  return new;
end;
$$;
create trigger catalogo_livros_sync_publication_place
before insert or update of local_publicacao, local_publicacao_id on public.catalogo_livros
for each row execute function public.catalog_sync_publication_place();
revoke all on function public.catalog_sync_publication_place() from public, anon, authenticated;

create function public.catalog_guard_publication_place()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is not null and not public.can_access_library_module('biblioteca') and (
    (tg_op = 'INSERT' and (new.local_publicacao is not null or new.local_publicacao_id is not null))
    or (tg_op = 'UPDATE' and (
      new.local_publicacao is distinct from old.local_publicacao
      or new.local_publicacao_id is distinct from old.local_publicacao_id
    ))
  ) then
    raise insufficient_privilege using message = 'Apenas a Biblioteca pode alterar local de publicação.';
  end if;
  return new;
end;
$$;
create trigger catalogo_livros_guard_publication_place
before insert or update of local_publicacao, local_publicacao_id on public.catalogo_livros
for each row execute function public.catalog_guard_publication_place();
revoke all on function public.catalog_guard_publication_place() from public, anon, authenticated;

alter table public.catalogo_locais_publicacao enable row level security;
revoke all on public.catalogo_locais_publicacao from anon, authenticated;
grant select, insert, update, delete on public.catalogo_locais_publicacao to authenticated;
create policy catalogo_locais_publicacao_staff_select on public.catalogo_locais_publicacao for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_locais_publicacao_library_insert on public.catalogo_locais_publicacao for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_locais_publicacao_library_update on public.catalogo_locais_publicacao for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_locais_publicacao_library_delete on public.catalogo_locais_publicacao for delete to authenticated
  using (public.can_access_library_module('biblioteca'));

create function public.library_set_work_publication_place(p_obra_id uuid, p_place_id uuid default null)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_livro_id uuid; v_place_name text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  if v_livro_id is null then return false; end if;
  if p_place_id is not null then
    select place.nome into v_place_name
    from public.catalogo_locais_publicacao place
    where place.id = p_place_id and (
      place.ativo or place.id = (select livro.local_publicacao_id from public.catalogo_livros livro where livro.id = v_livro_id)
    );
    if v_place_name is null then raise exception 'Local de publicação indisponível.' using errcode = '22023'; end if;
  end if;
  update public.catalogo_livros
  set local_publicacao = v_place_name, atualizado_em = now()
  where id = v_livro_id;
  return found;
end;
$$;
revoke all on function public.library_set_work_publication_place(uuid, uuid) from public, anon;
grant execute on function public.library_set_work_publication_place(uuid, uuid) to authenticated;

commit;
