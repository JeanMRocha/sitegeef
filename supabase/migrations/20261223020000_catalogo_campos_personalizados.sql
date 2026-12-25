begin;

create table public.catalogo_campos_personalizados (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  nome_normalizado text generated always as (lower(btrim(nome))) stored unique,
  tipo text not null check (tipo in ('texto', 'numero', 'data', 'url', 'selecao', 'booleano')),
  opcoes jsonb not null default '[]'::jsonb,
  exibir_no_opac boolean not null default true,
  ativo boolean not null default true,
  ordem integer not null default 100 check (ordem between 0 and 10000),
  criado_em timestamptz not null default now(),
  constraint catalogo_campos_personalizados_options_check check (
    jsonb_typeof(opcoes) = 'array'
    and (tipo = 'selecao' or opcoes = '[]'::jsonb)
    and (tipo <> 'selecao' or jsonb_array_length(opcoes) between 2 and 50)
  )
);

create table public.catalogo_livro_campos_personalizados (
  livro_id uuid not null references public.catalogo_livros(id) on delete cascade,
  campo_id uuid not null references public.catalogo_campos_personalizados(id) on delete restrict,
  valor text not null check (char_length(valor) between 1 and 1000),
  atualizado_em timestamptz not null default now(),
  primary key (livro_id, campo_id)
);
create index catalogo_livro_campos_personalizados_campo_idx
  on public.catalogo_livro_campos_personalizados (campo_id, livro_id);
create index catalogo_livro_campos_personalizados_valor_trgm_idx
  on public.catalogo_livro_campos_personalizados using gin (valor extensions.gin_trgm_ops);

alter table public.catalogo_campos_personalizados enable row level security;
alter table public.catalogo_livro_campos_personalizados enable row level security;
revoke all on public.catalogo_campos_personalizados, public.catalogo_livro_campos_personalizados from anon, authenticated;
grant select on public.catalogo_campos_personalizados, public.catalogo_livro_campos_personalizados to anon, authenticated;
grant insert, update, delete on public.catalogo_campos_personalizados, public.catalogo_livro_campos_personalizados to authenticated;

create policy catalogo_campos_public_select
  on public.catalogo_campos_personalizados for select to anon, authenticated
  using (ativo and exibir_no_opac);
create policy catalogo_campos_library_write
  on public.catalogo_campos_personalizados for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));
create policy catalogo_livro_campos_public_select
  on public.catalogo_livro_campos_personalizados for select to anon, authenticated
  using (
    exists (
      select 1 from public.catalogo_campos_personalizados campo
      where campo.id = catalogo_livro_campos_personalizados.campo_id
        and campo.ativo and campo.exibir_no_opac
    )
    and exists (
      select 1 from public.catalogo_livros livro
      where livro.id = catalogo_livro_campos_personalizados.livro_id and livro.ativo
    )
  );
create policy catalogo_livro_campos_library_write
  on public.catalogo_livro_campos_personalizados for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create function public.library_set_work_custom_fields(p_obra_id uuid, p_values jsonb)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
  v_entry record;
  v_campo public.catalogo_campos_personalizados%rowtype;
  v_count integer := 0;
  v_value text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_values is null or jsonb_typeof(p_values) <> 'object' then
    raise check_violation using message = 'Informe campos personalizados em formato de objeto.';
  end if;
  select count(*) into v_count from jsonb_object_keys(p_values);
  if v_count > 50 then raise check_violation using message = 'Informe até 50 campos personalizados.'; end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  if v_livro_id is null then raise exception 'Obra não encontrada' using errcode = '22023'; end if;

  for v_entry in select key, value from jsonb_each(p_values)
  loop
    v_count := v_count + 1;
    if v_entry.key !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Campo personalizado inválido' using errcode = '22023';
    end if;
    select * into v_campo from public.catalogo_campos_personalizados
      where id = v_entry.key::uuid;
    if not found or not v_campo.ativo then
      raise exception 'Campo personalizado indisponível' using errcode = '22023';
    end if;
    if jsonb_typeof(v_entry.value) not in ('string', 'null') then
      raise check_violation using message = 'Valores personalizados devem ser enviados como texto.';
    end if;
    v_value := nullif(btrim(v_entry.value #>> '{}'), '');
    if v_value is null then continue; end if;
    if char_length(v_value) > 1000 then
      raise check_violation using message = 'Valor personalizado excede 1000 caracteres.';
    end if;
    if v_campo.tipo = 'texto' and char_length(v_value) > 500 then
      raise check_violation using message = 'Campo de texto aceita até 500 caracteres.';
    elsif v_campo.tipo = 'numero' and v_value !~ '^-?[0-9]{1,15}(\.[0-9]{1,6})?$' then
      raise check_violation using message = 'Informe um número válido.';
    elsif v_campo.tipo = 'data' then
      begin perform v_value::date;
      exception when others then raise check_violation using message = 'Informe uma data válida.';
      end;
    elsif v_campo.tipo = 'url' and v_value !~* '^https?://[^[:space:]]{1,990}$' then
      raise check_violation using message = 'Informe uma URL HTTP ou HTTPS válida.';
    elsif v_campo.tipo = 'selecao' and not (v_campo.opcoes ? v_value) then
      raise check_violation using message = 'A opção selecionada não pertence ao campo.';
    elsif v_campo.tipo = 'booleano' and v_value not in ('true', 'false') then
      raise check_violation using message = 'Informe verdadeiro ou falso.';
    end if;
  end loop;

  delete from public.catalogo_livro_campos_personalizados where livro_id = v_livro_id;
  insert into public.catalogo_livro_campos_personalizados (livro_id, campo_id, valor)
    select v_livro_id, entry.key::uuid, nullif(btrim(entry.value #>> '{}'), '')
    from jsonb_each(p_values) entry
    where nullif(btrim(entry.value #>> '{}'), '') is not null;
  return true;
end;
$$;
revoke all on function public.library_set_work_custom_fields(uuid, jsonb) from public, anon;
grant execute on function public.library_set_work_custom_fields(uuid, jsonb) to authenticated;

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
      or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.busca_pattern escape E'\\')
      or exists (
        select 1 from public.catalogo_livro_campos_personalizados valor
        join public.catalogo_campos_personalizados campo on campo.id = valor.campo_id
        where valor.livro_id = livro.id and campo.ativo and campo.exibir_no_opac
          and valor.valor ilike termo.busca_pattern escape E'\\'
      ))
    and (termo.titulo = '' or livro.titulo ilike termo.titulo_pattern escape E'\\')
    and (termo.autor = '' or livro.autor ilike termo.autor_pattern escape E'\\')
    and (termo.editora = '' or livro.editora ilike termo.editora_pattern escape E'\\')
    and (termo.categoria = '' or livro.categoria ilike termo.categoria_pattern escape E'\\')
    and (termo.isbn = '' or livro.isbn ilike termo.isbn_pattern escape E'\\' or exists (select 1 from public.catalogo_identificadores identificador where identificador.livro_id = livro.id and identificador.valor ilike termo.isbn_pattern escape E'\\'))
    and (termo.idioma = '' or livro.idioma ilike termo.idioma_pattern escape E'\\')
    and (termo.serie = '' or livro.serie ilike termo.serie_pattern escape E'\\');
$$;
revoke all on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) from public;
grant execute on function public.biblioteca_buscar_catalogo_avancada(text, text, text, text, text, text, text, text) to anon, authenticated, service_role;

commit;
