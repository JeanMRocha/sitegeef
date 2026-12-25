begin;

create table public.catalogo_autores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 200),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.catalogo_editoras (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 200),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.catalogo_assuntos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 160),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.biblioteca_localizacoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 160),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  descricao text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.catalogo_livros
  add column autor_principal_id uuid references public.catalogo_autores(id) on delete set null,
  add column editora_id uuid references public.catalogo_editoras(id) on delete set null,
  add column assunto_principal_id uuid references public.catalogo_assuntos(id) on delete set null;
alter table public.exemplares add column localizacao_id uuid references public.biblioteca_localizacoes(id) on delete set null;

create table public.catalogo_livro_autores (
  livro_id uuid not null references public.catalogo_livros(id) on delete cascade,
  autor_id uuid not null references public.catalogo_autores(id) on delete restrict,
  ordem smallint not null default 1 check (ordem > 0),
  papel text not null default 'autor' check (papel in ('autor', 'organizador', 'tradutor', 'ilustrador', 'editor')),
  criado_em timestamptz not null default now(),
  primary key (livro_id, autor_id, papel),
  unique (livro_id, ordem, papel)
);

insert into public.catalogo_autores (nome)
select distinct btrim(autor) from public.catalogo_livros
where nullif(btrim(autor), '') is not null
on conflict (nome_normalizado) do nothing;
insert into public.catalogo_editoras (nome)
select distinct btrim(editora) from public.catalogo_livros
where nullif(btrim(editora), '') is not null
on conflict (nome_normalizado) do nothing;
insert into public.catalogo_assuntos (nome)
select distinct btrim(categoria) from public.catalogo_livros
where nullif(btrim(categoria), '') is not null
on conflict (nome_normalizado) do nothing;
insert into public.biblioteca_localizacoes (nome)
select distinct btrim(localizacao) from public.exemplares
where nullif(btrim(localizacao), '') is not null
on conflict (nome_normalizado) do nothing;

update public.catalogo_livros livro set autor_principal_id = autoridade.id
from public.catalogo_autores autoridade where lower(btrim(livro.autor)) = autoridade.nome_normalizado;
update public.catalogo_livros livro set editora_id = autoridade.id
from public.catalogo_editoras autoridade where lower(btrim(livro.editora)) = autoridade.nome_normalizado;
update public.catalogo_livros livro set assunto_principal_id = autoridade.id
from public.catalogo_assuntos autoridade where lower(btrim(livro.categoria)) = autoridade.nome_normalizado;
insert into public.catalogo_livro_autores (livro_id, autor_id, ordem, papel)
select livro.id, livro.autor_principal_id, 1, 'autor' from public.catalogo_livros livro
where livro.autor_principal_id is not null on conflict do nothing;
update public.exemplares exemplar set localizacao_id = autoridade.id
from public.biblioteca_localizacoes autoridade where lower(btrim(exemplar.localizacao)) = autoridade.nome_normalizado;

create index catalogo_livros_autor_principal_idx on public.catalogo_livros (autor_principal_id);
create index catalogo_livros_editora_idx on public.catalogo_livros (editora_id);
create index catalogo_livros_assunto_idx on public.catalogo_livros (assunto_principal_id);
create index exemplares_localizacao_idx on public.exemplares (localizacao_id);
create index catalogo_livro_autores_autor_idx on public.catalogo_livro_autores (autor_id, livro_id);

create or replace function public.catalog_sync_authority_references()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if nullif(btrim(new.autor), '') is not null then
    insert into public.catalogo_autores (nome) values (btrim(new.autor)) on conflict (nome_normalizado) do nothing;
    select id into new.autor_principal_id from public.catalogo_autores where nome_normalizado = lower(btrim(new.autor));
  else new.autor_principal_id := null; end if;
  if nullif(btrim(new.editora), '') is not null then
    insert into public.catalogo_editoras (nome) values (btrim(new.editora)) on conflict (nome_normalizado) do nothing;
    select id into new.editora_id from public.catalogo_editoras where nome_normalizado = lower(btrim(new.editora));
  else new.editora_id := null; end if;
  if nullif(btrim(new.categoria), '') is not null then
    insert into public.catalogo_assuntos (nome) values (btrim(new.categoria)) on conflict (nome_normalizado) do nothing;
    select id into new.assunto_principal_id from public.catalogo_assuntos where nome_normalizado = lower(btrim(new.categoria));
  else new.assunto_principal_id := null; end if;
  return new;
end;
$$;

create or replace function public.catalog_sync_primary_author_relation()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' and old.autor_principal_id is not null
    and old.autor_principal_id is distinct from new.autor_principal_id then
    delete from public.catalogo_livro_autores
    where livro_id = new.id and autor_id = old.autor_principal_id and papel = 'autor' and ordem = 1;
  end if;
  if new.autor_principal_id is not null then
    insert into public.catalogo_livro_autores (livro_id, autor_id, ordem, papel)
    values (new.id, new.autor_principal_id, 1, 'autor') on conflict (livro_id, autor_id, papel) do update set ordem = 1;
  end if;
  return new;
end;
$$;

create or replace function public.library_sync_copy_location()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if nullif(btrim(new.localizacao), '') is null then new.localizacao_id := null; return new; end if;
  insert into public.biblioteca_localizacoes (nome) values (btrim(new.localizacao)) on conflict (nome_normalizado) do nothing;
  select id into new.localizacao_id from public.biblioteca_localizacoes where nome_normalizado = lower(btrim(new.localizacao));
  return new;
end;
$$;

drop trigger if exists catalogo_livros_sync_authorities on public.catalogo_livros;
create trigger catalogo_livros_sync_authorities before insert or update of autor, editora, categoria
  on public.catalogo_livros for each row execute function public.catalog_sync_authority_references();
drop trigger if exists catalogo_livros_sync_primary_author on public.catalogo_livros;
create trigger catalogo_livros_sync_primary_author after insert or update of autor_principal_id
  on public.catalogo_livros for each row execute function public.catalog_sync_primary_author_relation();
drop trigger if exists exemplares_sync_location on public.exemplares;
create trigger exemplares_sync_location before insert or update of localizacao
  on public.exemplares for each row execute function public.library_sync_copy_location();
revoke all on function public.catalog_sync_authority_references() from public, anon, authenticated;
revoke all on function public.catalog_sync_primary_author_relation() from public, anon, authenticated;
revoke all on function public.library_sync_copy_location() from public, anon, authenticated;

alter table public.catalogo_autores enable row level security;
alter table public.catalogo_editoras enable row level security;
alter table public.catalogo_assuntos enable row level security;
alter table public.biblioteca_localizacoes enable row level security;
alter table public.catalogo_livro_autores enable row level security;
revoke all on public.catalogo_autores, public.catalogo_editoras, public.catalogo_assuntos,
  public.biblioteca_localizacoes, public.catalogo_livro_autores from anon, authenticated;
grant select on public.catalogo_autores, public.catalogo_editoras, public.catalogo_assuntos,
  public.catalogo_livro_autores to authenticated;
grant select on public.biblioteca_localizacoes to authenticated;
grant insert, update, delete on public.catalogo_autores, public.catalogo_editoras,
  public.catalogo_assuntos, public.biblioteca_localizacoes, public.catalogo_livro_autores to authenticated;

create policy catalogo_autores_staff_select on public.catalogo_autores for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_editoras_staff_select on public.catalogo_editoras for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_assuntos_staff_select on public.catalogo_assuntos for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_livro_autores_staff_select on public.catalogo_livro_autores for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy biblioteca_localizacoes_staff_select on public.biblioteca_localizacoes for select to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy catalogo_autores_biblioteca_insert on public.catalogo_autores for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_autores_biblioteca_update on public.catalogo_autores for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_autores_biblioteca_delete on public.catalogo_autores for delete to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy catalogo_editoras_biblioteca_insert on public.catalogo_editoras for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_editoras_biblioteca_update on public.catalogo_editoras for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_editoras_biblioteca_delete on public.catalogo_editoras for delete to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy catalogo_assuntos_biblioteca_insert on public.catalogo_assuntos for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_assuntos_biblioteca_update on public.catalogo_assuntos for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_assuntos_biblioteca_delete on public.catalogo_assuntos for delete to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy biblioteca_localizacoes_biblioteca_insert on public.biblioteca_localizacoes for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy biblioteca_localizacoes_biblioteca_update on public.biblioteca_localizacoes for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy biblioteca_localizacoes_biblioteca_delete on public.biblioteca_localizacoes for delete to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy catalogo_livro_autores_biblioteca_insert on public.catalogo_livro_autores for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_livro_autores_biblioteca_update on public.catalogo_livro_autores for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_livro_autores_biblioteca_delete on public.catalogo_livro_autores for delete to authenticated
  using (public.can_access_library_module('biblioteca'));

commit;
