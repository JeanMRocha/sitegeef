begin;

create table public.catalogo_idiomas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

insert into public.catalogo_idiomas (nome) values ('Português')
on conflict (nome_normalizado) do nothing;

alter table public.catalogo_livros
  add column idioma text,
  add column idioma_id uuid references public.catalogo_idiomas(id) on delete set null;
create index catalogo_livros_idioma_idx on public.catalogo_livros (idioma_id);
create index catalogo_livros_idioma_trgm_idx
  on public.catalogo_livros using gin (idioma extensions.gin_trgm_ops);

create or replace function public.catalog_sync_work_language_reference()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if nullif(btrim(new.idioma), '') is null then
    new.idioma_id := null;
  else
    insert into public.catalogo_idiomas (nome)
      values (btrim(new.idioma)) on conflict (nome_normalizado) do nothing;
    select id into new.idioma_id from public.catalogo_idiomas
      where nome_normalizado = lower(btrim(new.idioma));
  end if;
  return new;
end;
$$;
create trigger catalogo_livros_sync_language
  before insert or update of idioma on public.catalogo_livros
  for each row execute function public.catalog_sync_work_language_reference();
revoke all on function public.catalog_sync_work_language_reference() from public, anon, authenticated;

create or replace function public.biblioteca_buscar_catalogo_publico(p_busca text)
returns setof uuid language sql stable security invoker
set search_path = pg_catalog, public
as $$
  with term as (
    select '%' || replace(replace(replace(left(btrim(coalesce(p_busca, '')), 120), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as pattern
  )
  select livro.id
  from public.catalogo_livros livro cross join term
  where livro.ativo is true
    and (
      livro.titulo ilike term.pattern escape E'\\'
      or livro.autor ilike term.pattern escape E'\\'
      or livro.editora ilike term.pattern escape E'\\'
      or livro.categoria ilike term.pattern escape E'\\'
      or livro.isbn ilike term.pattern escape E'\\'
      or livro.idioma ilike term.pattern escape E'\\'
      or exists (
        select 1 from public.catalogo_identificadores identificador
        where identificador.livro_id = livro.id
          and identificador.valor ilike term.pattern escape E'\\'
      )
    );
$$;

alter table public.catalogo_idiomas enable row level security;
revoke all on public.catalogo_idiomas from anon, authenticated;
grant select, insert, update, delete on public.catalogo_idiomas to authenticated;
create policy catalogo_idiomas_select on public.catalogo_idiomas for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_idiomas_insert on public.catalogo_idiomas for insert to authenticated
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_idiomas_update on public.catalogo_idiomas for update to authenticated
  using (public.can_access_library_module('biblioteca')) with check (public.can_access_library_module('biblioteca'));
create policy catalogo_idiomas_delete on public.catalogo_idiomas for delete to authenticated
  using (public.can_access_library_module('biblioteca'));

alter function public.library_set_work_catalog_metadata(uuid, uuid[], uuid, uuid, uuid, uuid)
  rename to library_set_work_catalog_metadata_base;

create function public.library_set_work_catalog_metadata(
  p_obra_id uuid,
  p_autor_ids uuid[] default '{}',
  p_editora_id uuid default null,
  p_assunto_id uuid default null,
  p_tipo_material_id uuid default null,
  p_colecao_id uuid default null,
  p_idioma_id uuid default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_livro_id uuid; v_idioma text; v_saved boolean;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_idioma_id is not null then
    select nome into v_idioma from public.catalogo_idiomas where id = p_idioma_id and ativo;
    if v_idioma is null then raise exception 'Idioma indisponível' using errcode = '22023'; end if;
  end if;
  v_saved := public.library_set_work_catalog_metadata_base(
    p_obra_id, p_autor_ids, p_editora_id, p_assunto_id, p_tipo_material_id, p_colecao_id
  );
  if not v_saved then return false; end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  update public.catalogo_livros set idioma = v_idioma, atualizado_em = now() where id = v_livro_id;
  return true;
end;
$$;
revoke all on function public.library_set_work_catalog_metadata(uuid, uuid[], uuid, uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.library_set_work_catalog_metadata(uuid, uuid[], uuid, uuid, uuid, uuid, uuid) to authenticated;

commit;
