begin;

create table public.catalogo_tipos_materiais (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 120),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create table public.catalogo_colecoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 160),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  descricao text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.catalogo_livros
  add column tipo_material text,
  add column colecao text,
  add column tipo_material_id uuid references public.catalogo_tipos_materiais(id) on delete set null,
  add column colecao_id uuid references public.catalogo_colecoes(id) on delete set null;

insert into public.catalogo_tipos_materiais (nome) values
  ('Livro'), ('Revista'), ('Periódico'), ('Folheto'), ('Material audiovisual'), ('Outro')
on conflict (nome_normalizado) do nothing;
insert into public.catalogo_tipos_materiais (nome)
select distinct btrim(tipo_material) from public.catalogo_livros where nullif(btrim(tipo_material), '') is not null
on conflict (nome_normalizado) do nothing;
insert into public.catalogo_colecoes (nome)
select distinct btrim(colecao) from public.catalogo_livros where nullif(btrim(colecao), '') is not null
on conflict (nome_normalizado) do nothing;
update public.catalogo_livros livro set tipo_material_id = tipo.id
from public.catalogo_tipos_materiais tipo where lower(btrim(livro.tipo_material)) = tipo.nome_normalizado;
update public.catalogo_livros livro set colecao_id = colecao.id
from public.catalogo_colecoes colecao where lower(btrim(livro.colecao)) = colecao.nome_normalizado;
create index catalogo_livros_tipo_material_idx on public.catalogo_livros (tipo_material_id);
create index catalogo_livros_colecao_idx on public.catalogo_livros (colecao_id);

create or replace function public.catalog_sync_work_extension_references()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if nullif(btrim(new.tipo_material), '') is not null then
    insert into public.catalogo_tipos_materiais (nome) values (btrim(new.tipo_material)) on conflict (nome_normalizado) do nothing;
    select id into new.tipo_material_id from public.catalogo_tipos_materiais where nome_normalizado = lower(btrim(new.tipo_material));
  else new.tipo_material_id := null; end if;
  if nullif(btrim(new.colecao), '') is not null then
    insert into public.catalogo_colecoes (nome) values (btrim(new.colecao)) on conflict (nome_normalizado) do nothing;
    select id into new.colecao_id from public.catalogo_colecoes where nome_normalizado = lower(btrim(new.colecao));
  else new.colecao_id := null; end if;
  return new;
end;
$$;
drop trigger if exists catalogo_livros_sync_extensions on public.catalogo_livros;
create trigger catalogo_livros_sync_extensions before insert or update of tipo_material, colecao
  on public.catalogo_livros for each row execute function public.catalog_sync_work_extension_references();
revoke all on function public.catalog_sync_work_extension_references() from public, anon, authenticated;

alter table public.catalogo_tipos_materiais enable row level security;
alter table public.catalogo_colecoes enable row level security;
revoke all on public.catalogo_tipos_materiais, public.catalogo_colecoes from anon, authenticated;
grant select, insert, update, delete on public.catalogo_tipos_materiais, public.catalogo_colecoes to authenticated;
create policy catalogo_tipos_materiais_select on public.catalogo_tipos_materiais for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_colecoes_select on public.catalogo_colecoes for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_tipos_materiais_insert on public.catalogo_tipos_materiais for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_tipos_materiais_update on public.catalogo_tipos_materiais for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_tipos_materiais_delete on public.catalogo_tipos_materiais for delete to authenticated
  using (public.can_access_library_module('biblioteca'));
create policy catalogo_colecoes_insert on public.catalogo_colecoes for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_colecoes_update on public.catalogo_colecoes for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_colecoes_delete on public.catalogo_colecoes for delete to authenticated
  using (public.can_access_library_module('biblioteca'));

create or replace function public.library_set_work_catalog_metadata(
  p_obra_id uuid,
  p_autor_ids uuid[] default '{}',
  p_editora_id uuid default null,
  p_assunto_id uuid default null,
  p_tipo_material_id uuid default null,
  p_colecao_id uuid default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
  v_primary_author text;
  v_publisher text;
  v_subject text;
  v_material_type text;
  v_collection text;
  v_ids uuid[];
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select coalesce(array_agg(selecionado.id order by selecionado.ordem), '{}') into v_ids
  from (select escolha.id, min(escolha.ordem) as ordem
    from unnest(coalesce(p_autor_ids, '{}')) with ordinality escolha(id, ordem)
    where escolha.id is not null group by escolha.id) selecionado;
  select livro_id into v_livro_id from public.obras where id = p_obra_id for update;
  if v_livro_id is null then return false; end if;
  if exists (select 1 from unnest(v_ids) escolha(id) left join public.catalogo_autores autor on autor.id = escolha.id and autor.ativo where autor.id is null) then
    raise exception 'Autor não existe ou está inativo' using errcode = '22023';
  end if;
  if p_editora_id is not null and not exists(select 1 from public.catalogo_editoras where id = p_editora_id and ativo) then raise exception 'Editora indisponível' using errcode = '22023'; end if;
  if p_assunto_id is not null and not exists(select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo) then raise exception 'Assunto indisponível' using errcode = '22023'; end if;
  if p_tipo_material_id is not null and not exists(select 1 from public.catalogo_tipos_materiais where id = p_tipo_material_id and ativo) then raise exception 'Tipo de material indisponível' using errcode = '22023'; end if;
  if p_colecao_id is not null and not exists(select 1 from public.catalogo_colecoes where id = p_colecao_id and ativo) then raise exception 'Coleção indisponível' using errcode = '22023'; end if;
  select nome into v_primary_author from public.catalogo_autores where id = v_ids[1] and ativo;
  select nome into v_publisher from public.catalogo_editoras where id = p_editora_id and ativo;
  select nome into v_subject from public.catalogo_assuntos where id = p_assunto_id and ativo;
  select nome into v_material_type from public.catalogo_tipos_materiais where id = p_tipo_material_id and ativo;
  select nome into v_collection from public.catalogo_colecoes where id = p_colecao_id and ativo;
  update public.catalogo_livros set autor = v_primary_author, editora = v_publisher, categoria = v_subject,
    tipo_material = v_material_type, colecao = v_collection, atualizado_em = now() where id = v_livro_id;
  delete from public.catalogo_livro_autores where livro_id = v_livro_id and papel = 'autor';
  insert into public.catalogo_livro_autores (livro_id, autor_id, ordem, papel)
    select v_livro_id, escolhido.id, escolhido.ordem::smallint, 'autor'
    from unnest(v_ids) with ordinality escolhido(id, ordem)
    on conflict (livro_id, autor_id, papel) do update set ordem = excluded.ordem;
  return true;
end;
$$;
revoke all on function public.library_set_work_catalog_metadata(uuid, uuid[], uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.library_set_work_catalog_metadata(uuid, uuid[], uuid, uuid, uuid, uuid) to authenticated;

commit;
