begin;

alter table public.catalogo_assunto_relacoes drop constraint catalogo_assunto_relacoes_tipo_check;
alter table public.catalogo_assunto_relacoes add constraint catalogo_assunto_relacoes_tipo_check check (tipo in ('mais_amplo', 'relacionado', 'ver_tambem', 'equivalente'));
grant select on public.catalogo_assunto_relacoes to anon;
create policy catalogo_assunto_relacoes_opac_equivalentes on public.catalogo_assunto_relacoes for select to anon
  using (tipo = 'equivalente' and exists (
    select 1 from public.catalogo_assuntos origem
    join public.catalogo_assuntos destino on destino.id = catalogo_assunto_relacoes.relacionado_id
    where origem.id = catalogo_assunto_relacoes.assunto_id and origem.ativo and destino.ativo
  ));

create or replace function public.library_set_subject_relation(
  p_assunto_id uuid, p_relacionado_id uuid, p_tipo text, p_ativo boolean
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_ciclo boolean;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_tipo not in ('mais_amplo', 'relacionado', 'ver_tambem', 'equivalente')
    or p_assunto_id is null or p_relacionado_id is null or p_assunto_id = p_relacionado_id then
    raise exception 'Relação de assunto inválida' using errcode = '22023';
  end if;
  if not exists (select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo)
    or not exists (select 1 from public.catalogo_assuntos where id = p_relacionado_id and ativo) then
    raise exception 'Os dois assuntos precisam estar ativos' using errcode = '22023';
  end if;
  if p_ativo and p_tipo = 'mais_amplo' then
    with recursive ancestrais(id) as (
      select p_relacionado_id
      union
      select rel.relacionado_id from public.catalogo_assunto_relacoes rel
      join ancestrais arvore on rel.assunto_id = arvore.id
      where rel.tipo = 'mais_amplo'
    ) select exists (select 1 from ancestrais where id = p_assunto_id) into v_ciclo;
    if v_ciclo then raise exception 'A relação criaria um ciclo na hierarquia dos assuntos' using errcode = '23514'; end if;
  end if;
  if p_ativo then
    insert into public.catalogo_assunto_relacoes (assunto_id, relacionado_id, tipo, criado_por)
    values (p_assunto_id, p_relacionado_id, p_tipo, auth.uid()) on conflict (assunto_id, relacionado_id, tipo) do nothing;
    if p_tipo in ('relacionado', 'ver_tambem', 'equivalente') then
      insert into public.catalogo_assunto_relacoes (assunto_id, relacionado_id, tipo, criado_por)
      values (p_relacionado_id, p_assunto_id, p_tipo, auth.uid()) on conflict (assunto_id, relacionado_id, tipo) do nothing;
    end if;
  else
    delete from public.catalogo_assunto_relacoes where assunto_id = p_assunto_id and relacionado_id = p_relacionado_id and tipo = p_tipo;
    if p_tipo in ('relacionado', 'ver_tambem', 'equivalente') then
      delete from public.catalogo_assunto_relacoes where assunto_id = p_relacionado_id and relacionado_id = p_assunto_id and tipo = p_tipo;
    end if;
  end if;
  return true;
end;
$$;

revoke all on function public.library_set_subject_relation(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.library_set_subject_relation(uuid, uuid, text, boolean) to authenticated;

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
      or exists (select 1 from public.catalogo_livro_assuntos atribuido join public.catalogo_assunto_relacoes equivalente on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente' join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id where atribuido.livro_id = livro.id and termo_equivalente.nome ilike termo.busca_pattern escape E'\\')
      or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.busca_pattern escape E'\\')
      or exists (select 1 from public.catalogo_livro_campos_personalizados valor join public.catalogo_campos_personalizados campo on campo.id = valor.campo_id where valor.livro_id = livro.id and campo.ativo and campo.exibir_no_opac and valor.valor ilike termo.busca_pattern escape E'\\'))
    and (termo.titulo = '' or livro.titulo ilike termo.titulo_pattern escape E'\\')
    and (termo.autor = '' or livro.autor ilike termo.autor_pattern escape E'\\')
    and (termo.editora = '' or livro.editora ilike termo.editora_pattern escape E'\\')
    and (termo.categoria = '' or livro.categoria ilike termo.categoria_pattern escape E'\\'
      or exists (select 1 from public.catalogo_livro_assuntos rel join public.catalogo_assuntos assunto on assunto.id = rel.assunto_id where rel.livro_id = livro.id and assunto.nome ilike termo.categoria_pattern escape E'\\')
      or exists (select 1 from public.catalogo_livro_assuntos atribuido join public.catalogo_assunto_relacoes equivalente on equivalente.assunto_id = atribuido.assunto_id and equivalente.tipo = 'equivalente' join public.catalogo_assuntos termo_equivalente on termo_equivalente.id = equivalente.relacionado_id where atribuido.livro_id = livro.id and termo_equivalente.nome ilike termo.categoria_pattern escape E'\\'))
    and (termo.isbn = '' or livro.isbn ilike termo.isbn_pattern escape E'\\' or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.isbn_pattern escape E'\\'))
    and (termo.idioma = '' or livro.idioma ilike termo.idioma_pattern escape E'\\')
    and (termo.serie = '' or livro.serie ilike termo.serie_pattern escape E'\\');
$$;
revoke all on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) from public;
grant execute on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) to anon, authenticated, service_role;

commit;
