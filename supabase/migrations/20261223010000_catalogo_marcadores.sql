begin;

create table public.catalogo_marcadores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  url text check (url is null or (char_length(url) <= 2048 and url ~ '^https?://')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.catalogo_livro_marcadores (
  livro_id uuid not null references public.catalogo_livros(id) on delete cascade,
  marcador_id uuid not null references public.catalogo_marcadores(id) on delete restrict,
  criado_em timestamptz not null default now(),
  primary key (livro_id, marcador_id)
);

create index catalogo_livro_marcadores_marcador_idx
  on public.catalogo_livro_marcadores (marcador_id, livro_id);

alter table public.catalogo_marcadores enable row level security;
alter table public.catalogo_livro_marcadores enable row level security;
revoke all on public.catalogo_marcadores, public.catalogo_livro_marcadores from anon, authenticated;
grant select on public.catalogo_marcadores, public.catalogo_livro_marcadores to anon, authenticated;
grant insert, update, delete on public.catalogo_marcadores, public.catalogo_livro_marcadores to authenticated;

create policy catalogo_marcadores_public_select
  on public.catalogo_marcadores for select to anon, authenticated
  using (ativo);
create policy catalogo_marcadores_library_write
  on public.catalogo_marcadores for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create policy catalogo_livro_marcadores_public_select
  on public.catalogo_livro_marcadores for select to anon, authenticated
  using (exists (
    select 1 from public.catalogo_livros livro
    where livro.id = catalogo_livro_marcadores.livro_id and livro.ativo
  ));
create policy catalogo_livro_marcadores_library_write
  on public.catalogo_livro_marcadores for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create function public.library_set_work_markers(p_obra_id uuid, p_marcador_ids uuid[])
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_livro_id uuid; v_requested integer; v_active integer;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if coalesce(cardinality(p_marcador_ids), 0) > 50 then
    raise check_violation using message = 'Selecione até 50 marcadores.';
  end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  if v_livro_id is null then raise exception 'Obra não encontrada' using errcode = '22023'; end if;
  select count(distinct ids.marcador_id) into v_requested
    from unnest(coalesce(p_marcador_ids, '{}'::uuid[])) as ids(marcador_id);
  select count(*) into v_active from public.catalogo_marcadores marker
    where marker.id = any(coalesce(p_marcador_ids, '{}'::uuid[]))
      and (marker.ativo or exists (
        select 1 from public.catalogo_livro_marcadores relation
        where relation.livro_id = v_livro_id and relation.marcador_id = marker.id
      ));
  if v_requested <> v_active then
    raise exception 'Marcador inválido ou inativo' using errcode = '22023';
  end if;
  delete from public.catalogo_livro_marcadores where livro_id = v_livro_id;
  insert into public.catalogo_livro_marcadores (livro_id, marcador_id)
    select v_livro_id, ids.marcador_id from unnest(coalesce(p_marcador_ids, '{}'::uuid[])) as ids(marcador_id);
  return true;
end;
$$;
revoke all on function public.library_set_work_markers(uuid, uuid[]) from public, anon;
grant execute on function public.library_set_work_markers(uuid, uuid[]) to authenticated;

commit;
