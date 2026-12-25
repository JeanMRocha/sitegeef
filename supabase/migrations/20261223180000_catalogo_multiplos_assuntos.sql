begin;

create table public.catalogo_livro_assuntos (
  livro_id uuid not null references public.catalogo_livros(id) on delete cascade,
  assunto_id uuid not null references public.catalogo_assuntos(id) on delete restrict,
  principal boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (livro_id, assunto_id)
);
create unique index catalogo_livro_assuntos_principal_idx
  on public.catalogo_livro_assuntos (livro_id) where principal;
create index catalogo_livro_assuntos_assunto_idx
  on public.catalogo_livro_assuntos (assunto_id, livro_id);

insert into public.catalogo_livro_assuntos (livro_id, assunto_id, principal)
select id, assunto_principal_id, true from public.catalogo_livros where assunto_principal_id is not null
on conflict (livro_id, assunto_id) do nothing;

alter table public.catalogo_livro_assuntos enable row level security;
revoke all on public.catalogo_livro_assuntos from anon, authenticated;
grant select on public.catalogo_livro_assuntos to authenticated;
grant select on public.catalogo_assuntos, public.catalogo_livro_assuntos to anon;
create policy catalogo_livro_assuntos_staff_read on public.catalogo_livro_assuntos for select to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
create policy catalogo_assuntos_opac_read on public.catalogo_assuntos for select to anon using (ativo);
create policy catalogo_livro_assuntos_opac_read on public.catalogo_livro_assuntos for select to anon
  using (exists (select 1 from public.catalogo_livros livro where livro.id = livro_id and livro.ativo));

create or replace function public.catalog_sync_primary_subject_assignment()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' and old.assunto_principal_id is not distinct from new.assunto_principal_id then return new; end if;
  delete from public.catalogo_livro_assuntos where livro_id = new.id and principal
    and assunto_id is distinct from new.assunto_principal_id;
  if new.assunto_principal_id is not null then
    insert into public.catalogo_livro_assuntos (livro_id, assunto_id, principal)
    values (new.id, new.assunto_principal_id, true)
    on conflict (livro_id, assunto_id) do update set principal = true;
  end if;
  return new;
end;
$$;
create trigger catalogo_livros_sync_primary_subject_assignment
after insert or update of assunto_principal_id on public.catalogo_livros
for each row execute function public.catalog_sync_primary_subject_assignment();
revoke all on function public.catalog_sync_primary_subject_assignment() from public, anon, authenticated;

create or replace function public.library_set_work_subjects(p_obra_id uuid, p_assunto_ids uuid[])
returns integer language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_livro_id uuid; v_assunto_id uuid; v_nome text; v_count integer; v_updated integer := 0;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_obra_id is null or coalesce(cardinality(p_assunto_ids), 0) > 50
    or exists (select 1 from unnest(coalesce(p_assunto_ids, '{}'::uuid[])) as selecionado(id) group by id having id is null or count(*) > 1) then
    raise exception 'Obra ou lista de assuntos inválida' using errcode = '22023';
  end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  if not found or v_livro_id is null then raise exception 'Obra não encontrada no catálogo' using errcode = '22023'; end if;
  if exists (
    select 1 from unnest(coalesce(p_assunto_ids, '{}'::uuid[])) selecionado(id)
    left join public.catalogo_assuntos assunto on assunto.id = selecionado.id and assunto.ativo
    where assunto.id is null
  ) then raise exception 'Todos os assuntos precisam estar ativos' using errcode = '22023'; end if;
  select assunto.id, assunto.nome into v_assunto_id, v_nome
  from unnest(coalesce(p_assunto_ids, '{}'::uuid[])) with ordinality selecionado(id, ordem)
  join public.catalogo_assuntos assunto on assunto.id = selecionado.id
  order by selecionado.ordem limit 1;
  update public.catalogo_livros set categoria = v_nome where id = v_livro_id;
  delete from public.catalogo_livro_assuntos where livro_id = v_livro_id;
  insert into public.catalogo_livro_assuntos (livro_id, assunto_id, principal)
  select v_livro_id, selecionado.id, selecionado.ordem = 1
  from unnest(coalesce(p_assunto_ids, '{}'::uuid[])) with ordinality selecionado(id, ordem);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.library_set_work_subjects(uuid, uuid[]) from public, anon;
grant execute on function public.library_set_work_subjects(uuid, uuid[]) to authenticated;

create or replace function public.biblioteca_buscar_catalogo_avancada(
  p_busca text default null,
  p_titulo text default null,
  p_autor text default null,
  p_editora text default null,
  p_categoria text default null,
  p_isbn text default null,
  p_idioma text default null,
  p_serie text default null
)
returns setof uuid language sql stable security invoker
set search_path = pg_catalog, public
as $$
  with termos as (
    select left(btrim(coalesce(p_busca, '')), 120) as busca,
      left(btrim(coalesce(p_titulo, '')), 120) as titulo,
      left(btrim(coalesce(p_autor, '')), 120) as autor,
      left(btrim(coalesce(p_editora, '')), 120) as editora,
      left(btrim(coalesce(p_categoria, '')), 120) as categoria,
      left(btrim(coalesce(p_isbn, '')), 120) as isbn,
      left(btrim(coalesce(p_idioma, '')), 120) as idioma,
      left(btrim(coalesce(p_serie, '')), 120) as serie
  ), padroes as (
    select '%' || replace(replace(replace(busca, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as busca_pattern,
      '%' || replace(replace(replace(titulo, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as titulo_pattern,
      '%' || replace(replace(replace(autor, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as autor_pattern,
      '%' || replace(replace(replace(editora, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as editora_pattern,
      '%' || replace(replace(replace(categoria, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as categoria_pattern,
      '%' || replace(replace(replace(isbn, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as isbn_pattern,
      '%' || replace(replace(replace(idioma, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as idioma_pattern,
      '%' || replace(replace(replace(serie, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as serie_pattern,
      termos.* from termos
  )
  select livro.id from public.catalogo_livros livro cross join padroes termo
  where livro.ativo is true
    and (termo.busca <> '' or termo.titulo <> '' or termo.autor <> '' or termo.editora <> '' or termo.categoria <> '' or termo.isbn <> '' or termo.idioma <> '' or termo.serie <> '')
    and (termo.busca = '' or livro.titulo ilike termo.busca_pattern escape E'\\'
      or livro.autor ilike termo.busca_pattern escape E'\\'
      or livro.editora ilike termo.busca_pattern escape E'\\'
      or livro.categoria ilike termo.busca_pattern escape E'\\'
      or livro.isbn ilike termo.busca_pattern escape E'\\'
      or livro.idioma ilike termo.busca_pattern escape E'\\'
      or livro.serie ilike termo.busca_pattern escape E'\\'
      or exists (select 1 from public.catalogo_livro_assuntos rel join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id where rel.livro_id = livro.id and assunto.nome ilike termo.busca_pattern escape E'\\')
      or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.busca_pattern escape E'\\')
      or exists (select 1 from public.catalogo_livro_campos_personalizados valor join public.catalogo_campos_personalizados campo on campo.id = valor.campo_id where valor.livro_id = livro.id and campo.ativo and campo.exibir_no_opac and valor.valor ilike termo.busca_pattern escape E'\\'))
    and (termo.titulo = '' or livro.titulo ilike termo.titulo_pattern escape E'\\')
    and (termo.autor = '' or livro.autor ilike termo.autor_pattern escape E'\\')
    and (termo.editora = '' or livro.editora ilike termo.editora_pattern escape E'\\')
    and (termo.categoria = '' or livro.categoria ilike termo.categoria_pattern escape E'\\'
      or exists (select 1 from public.catalogo_livro_assuntos rel join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id where rel.livro_id = livro.id and assunto.nome ilike termo.categoria_pattern escape E'\\'))
    and (termo.isbn = '' or livro.isbn ilike termo.isbn_pattern escape E'\\' or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.isbn_pattern escape E'\\'))
    and (termo.idioma = '' or livro.idioma ilike termo.idioma_pattern escape E'\\')
    and (termo.serie = '' or livro.serie ilike termo.serie_pattern escape E'\\');
$$;
revoke all on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) from public;
grant execute on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) to anon, authenticated, service_role;

commit;
