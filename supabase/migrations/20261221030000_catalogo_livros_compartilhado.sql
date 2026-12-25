begin;

create or replace function public.book_catalog_key(book_title text, book_author text, book_isbn text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select case
    when nullif(regexp_replace(lower(trim(coalesce(book_isbn, ''))), '[^0-9x]', '', 'g'), '') is not null
      then 'isbn:' || regexp_replace(lower(trim(book_isbn)), '[^0-9x]', '', 'g')
    else 'title:' || lower(trim(book_title)) || '|' || lower(trim(coalesce(book_author, '')))
  end;
$$;

create table if not exists public.catalogo_livros (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  autor text,
  editora text,
  isbn text,
  categoria text,
  sinopse text,
  capa_url text,
  publico text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  chave_catalogo text generated always as (public.book_catalog_key(titulo, autor, isbn)) stored unique
);

alter table public.obras add column if not exists livro_id uuid;
alter table public.produtos_livraria add column if not exists livro_id uuid;

insert into public.catalogo_livros (titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
select distinct on (public.book_catalog_key(obra.titulo, obra.autor, obra.isbn))
  obra.titulo, obra.autor, obra.editora, obra.isbn, obra.categoria, obra.sinopse, obra.capa_url, obra.publico, coalesce(obra.ativo, true)
from public.obras obra
order by public.book_catalog_key(obra.titulo, obra.autor, obra.isbn), obra.criado_em, obra.id
on conflict (chave_catalogo) do nothing;

update public.obras obra
set livro_id = livro.id
from public.catalogo_livros livro
where livro.chave_catalogo = public.book_catalog_key(obra.titulo, obra.autor, obra.isbn)
  and obra.livro_id is null;

insert into public.catalogo_livros (titulo, autor, categoria, capa_url, ativo)
select distinct on (public.book_catalog_key(produto.titulo, produto.autor, null))
  produto.titulo, produto.autor, produto.categoria, produto.capa_url, coalesce(produto.ativo, true)
from public.produtos_livraria produto
where not exists (
  select 1 from public.catalogo_livros livro
  where livro.chave_catalogo = public.book_catalog_key(produto.titulo, produto.autor, null)
)
order by public.book_catalog_key(produto.titulo, produto.autor, null), produto.criado_em, produto.id
on conflict (chave_catalogo) do nothing;

update public.produtos_livraria produto
set livro_id = livro.id
from public.catalogo_livros livro
where livro.chave_catalogo = public.book_catalog_key(produto.titulo, produto.autor, null)
  and produto.livro_id is null;

alter table public.obras alter column livro_id set not null;
alter table public.produtos_livraria alter column livro_id set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'obras_livro_id_fkey') then
    alter table public.obras add constraint obras_livro_id_fkey
      foreign key (livro_id) references public.catalogo_livros(id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'produtos_livraria_livro_id_fkey') then
    alter table public.produtos_livraria add constraint produtos_livraria_livro_id_fkey
      foreign key (livro_id) references public.catalogo_livros(id) on delete restrict;
  end if;
end;
$$;

create index if not exists obras_livro_id_idx on public.obras (livro_id);
create index if not exists produtos_livraria_livro_id_idx on public.produtos_livraria (livro_id);

alter table public.catalogo_livros enable row level security;
drop policy if exists catalogo_livros_public_select on public.catalogo_livros;
create policy catalogo_livros_public_select
  on public.catalogo_livros for select to anon, authenticated
  using (ativo is true);
drop policy if exists catalogo_livros_staff_all on public.catalogo_livros;
create policy catalogo_livros_staff_all
  on public.catalogo_livros for all to authenticated
  using (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'))
  with check (public.can_access_library_module('biblioteca') or public.can_access_library_module('livraria'));
grant select on public.catalogo_livros to anon, authenticated;
grant insert, update, delete on public.catalogo_livros to authenticated;

create or replace function public.catalog_upsert_book(
  p_titulo text, p_autor text, p_editora text, p_isbn text,
  p_categoria text, p_sinopse text, p_capa_url text, p_publico text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_livro_id uuid;
begin
  if nullif(trim(p_isbn), '') is not null then
    select id into v_livro_id
      from public.catalogo_livros
      where chave_catalogo = public.book_catalog_key(p_titulo, p_autor, p_isbn);
  else
    select (array_agg(id))[1] into v_livro_id
      from public.catalogo_livros
      where lower(trim(titulo)) = lower(trim(p_titulo))
        and lower(trim(coalesce(autor, ''))) = lower(trim(coalesce(p_autor, '')))
      having count(*) = 1;
  end if;

  if v_livro_id is null then
    insert into public.catalogo_livros (titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
    values (trim(p_titulo), nullif(trim(p_autor), ''), nullif(trim(p_editora), ''), nullif(trim(p_isbn), ''), nullif(trim(p_categoria), ''), nullif(trim(p_sinopse), ''), nullif(trim(p_capa_url), ''), nullif(trim(p_publico), ''), true)
    on conflict (chave_catalogo) do update set
      titulo = excluded.titulo, autor = excluded.autor, editora = coalesce(excluded.editora, catalogo_livros.editora),
      categoria = coalesce(excluded.categoria, catalogo_livros.categoria), sinopse = coalesce(excluded.sinopse, catalogo_livros.sinopse),
      capa_url = coalesce(excluded.capa_url, catalogo_livros.capa_url), publico = coalesce(excluded.publico, catalogo_livros.publico),
      ativo = true, atualizado_em = now()
    returning id into v_livro_id;
  else
    update public.catalogo_livros
      set titulo = trim(p_titulo), autor = coalesce(nullif(trim(p_autor), ''), autor),
          editora = coalesce(nullif(trim(p_editora), ''), editora), isbn = coalesce(nullif(trim(p_isbn), ''), isbn),
          categoria = coalesce(nullif(trim(p_categoria), ''), categoria), sinopse = coalesce(nullif(trim(p_sinopse), ''), sinopse),
          capa_url = coalesce(nullif(trim(p_capa_url), ''), capa_url), publico = coalesce(nullif(trim(p_publico), ''), publico),
          ativo = true, atualizado_em = now()
      where id = v_livro_id;
  end if;

  update public.obras obra
    set titulo = livro.titulo, autor = livro.autor, editora = livro.editora, isbn = livro.isbn,
        categoria = livro.categoria, sinopse = livro.sinopse, capa_url = livro.capa_url, publico = livro.publico
    from public.catalogo_livros livro where obra.livro_id = v_livro_id and livro.id = v_livro_id;
  update public.produtos_livraria produto
    set titulo = livro.titulo, autor = livro.autor, categoria = livro.categoria, capa_url = livro.capa_url
    from public.catalogo_livros livro where produto.livro_id = v_livro_id and livro.id = v_livro_id;
  return v_livro_id;
end;
$$;

revoke all on function public.catalog_upsert_book(text, text, text, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.library_create_work(
  p_titulo text, p_autor text default null, p_editora text default null, p_isbn text default null,
  p_categoria text default null, p_sinopse text default null, p_capa_url text default null, p_publico text default null
)
returns public.obras
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
  v_obra public.obras%rowtype;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if nullif(trim(p_titulo), '') is null then
    raise check_violation using message = 'O título é obrigatório.';
  end if;
  v_livro_id := public.catalog_upsert_book(p_titulo, p_autor, p_editora, p_isbn, p_categoria, p_sinopse, p_capa_url, p_publico);

  select * into v_obra from public.obras where livro_id = v_livro_id order by criado_em, id limit 1 for update;
  if found then
    return v_obra;
  end if;

  insert into public.obras (livro_id, titulo, autor, editora, isbn, categoria, sinopse, capa_url, publico, ativo)
  values (v_livro_id, trim(p_titulo), nullif(trim(p_autor), ''), nullif(trim(p_editora), ''), nullif(trim(p_isbn), ''), nullif(trim(p_categoria), ''), nullif(trim(p_sinopse), ''), nullif(trim(p_capa_url), ''), nullif(trim(p_publico), ''), true)
  returning * into v_obra;
  return v_obra;
end;
$$;

create or replace function public.library_update_work(
  p_obra_id uuid, p_titulo text, p_autor text default null, p_editora text default null, p_isbn text default null,
  p_categoria text default null, p_sinopse text default null, p_capa_url text default null, p_publico text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id for update;
  if not found then return false; end if;
  update public.catalogo_livros
    set titulo = trim(p_titulo), autor = coalesce(nullif(trim(p_autor), ''), autor),
        editora = coalesce(nullif(trim(p_editora), ''), editora), isbn = coalesce(nullif(trim(p_isbn), ''), isbn),
        categoria = coalesce(nullif(trim(p_categoria), ''), categoria), sinopse = coalesce(nullif(trim(p_sinopse), ''), sinopse),
        capa_url = coalesce(nullif(trim(p_capa_url), ''), capa_url), publico = coalesce(nullif(trim(p_publico), ''), publico),
        atualizado_em = now()
    where id = v_livro_id;
  update public.obras obra
    set titulo = livro.titulo, autor = livro.autor, editora = livro.editora, isbn = livro.isbn,
        categoria = livro.categoria, sinopse = livro.sinopse, capa_url = livro.capa_url, publico = livro.publico
    from public.catalogo_livros livro
    where obra.livro_id = v_livro_id and livro.id = v_livro_id;
  update public.produtos_livraria produto
    set titulo = livro.titulo, autor = livro.autor, categoria = livro.categoria, capa_url = livro.capa_url
    from public.catalogo_livros livro where produto.livro_id = v_livro_id and livro.id = v_livro_id;
  return true;
end;
$$;

create or replace function public.store_create_product(
  p_titulo text, p_autor text default null, p_categoria text default null, p_capa_url text default null,
  p_qtd_estoque integer default 0, p_estoque_minimo integer default 2, p_valor_custo numeric default null, p_valor_venda numeric default null, p_isbn text default null
)
returns public.produtos_livraria
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
  v_produto public.produtos_livraria%rowtype;
  v_estoque_inicial integer := coalesce(p_qtd_estoque, 0);
begin
  if not public.can_access_library_module('livraria') then
    raise insufficient_privilege using message = 'Acesso ao módulo Livraria necessário.';
  end if;
  if nullif(trim(p_titulo), '') is null or coalesce(p_qtd_estoque, 0) < 0 or coalesce(p_estoque_minimo, 0) < 0
    or coalesce(p_valor_custo, 0) < 0 or coalesce(p_valor_venda, 0) < 0 then
    raise check_violation using message = 'Título e quantidades de estoque são inválidos.';
  end if;
  v_livro_id := public.catalog_upsert_book(p_titulo, p_autor, null, p_isbn, p_categoria, null, p_capa_url, null);
  insert into public.produtos_livraria (livro_id, titulo, autor, categoria, capa_url, qtd_estoque, estoque_minimo, valor_custo, valor_venda, status, ativo)
  values (v_livro_id, trim(p_titulo), nullif(trim(p_autor), ''), nullif(trim(p_categoria), ''), nullif(trim(p_capa_url), ''), 0, coalesce(p_estoque_minimo, 2), p_valor_custo, p_valor_venda, 'indisponivel', true)
  returning * into v_produto;
  if v_estoque_inicial > 0 then
    perform public.store_register_movement(v_produto.id, null, 'entrada', v_estoque_inicial, p_valor_custo, null, null, null, 'Estoque inicial do produto.');
    select * into v_produto from public.produtos_livraria where id = v_produto.id;
  end if;
  return v_produto;
end;
$$;

create or replace function public.store_update_product(
  p_produto_id uuid, p_titulo text, p_autor text default null, p_categoria text default null, p_capa_url text default null,
  p_qtd_estoque integer default null, p_estoque_minimo integer default null, p_valor_custo numeric default null, p_valor_venda numeric default null, p_isbn text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
  v_produto public.produtos_livraria%rowtype;
begin
  if not public.can_access_library_module('livraria') then
    raise insufficient_privilege using message = 'Acesso ao módulo Livraria necessário.';
  end if;
  select * into v_produto from public.produtos_livraria where id = p_produto_id for update;
  if not found then return false; end if;
  if coalesce(p_estoque_minimo, v_produto.estoque_minimo, 0) < 0
    or coalesce(p_valor_custo, v_produto.valor_custo, 0) < 0
    or coalesce(p_valor_venda, v_produto.valor_venda, 0) < 0 then
    raise check_violation using message = 'Estoque mínimo e valores não podem ser negativos.';
  end if;
  v_livro_id := v_produto.livro_id;
  if p_qtd_estoque is not null and p_qtd_estoque <> coalesce(v_produto.qtd_estoque, 0) then
    if p_qtd_estoque < 0 then
      raise check_violation using message = 'O estoque não pode ser negativo.';
    elsif p_qtd_estoque > coalesce(v_produto.qtd_estoque, 0) then
      perform public.store_register_movement(p_produto_id, null, 'entrada', p_qtd_estoque - coalesce(v_produto.qtd_estoque, 0), v_produto.valor_custo, null, null, null, 'Ajuste de estoque pelo cadastro do produto.');
    else
      perform public.store_register_movement(p_produto_id, null, 'baixa_perda', coalesce(v_produto.qtd_estoque, 0) - p_qtd_estoque, v_produto.valor_custo, null, null, null, 'Ajuste de estoque pelo cadastro do produto.');
    end if;
  end if;
  update public.catalogo_livros
    set titulo = coalesce(nullif(trim(p_titulo), ''), titulo), autor = coalesce(nullif(trim(p_autor), ''), autor),
        isbn = coalesce(nullif(trim(p_isbn), ''), isbn), categoria = coalesce(nullif(trim(p_categoria), ''), categoria),
        capa_url = coalesce(nullif(trim(p_capa_url), ''), capa_url), atualizado_em = now()
    where id = v_livro_id;
  update public.obras obra
    set titulo = livro.titulo, autor = livro.autor, editora = livro.editora, isbn = livro.isbn,
        categoria = livro.categoria, sinopse = livro.sinopse, capa_url = livro.capa_url, publico = livro.publico
    from public.catalogo_livros livro where obra.livro_id = v_livro_id and livro.id = v_livro_id;
  update public.produtos_livraria produto
    set titulo = livro.titulo, autor = livro.autor, categoria = livro.categoria, capa_url = livro.capa_url,
        status = case when produto.qtd_estoque = 0 then 'indisponivel' else 'disponivel' end
    from public.catalogo_livros livro
    where produto.livro_id = v_livro_id and livro.id = v_livro_id;
  update public.produtos_livraria
    set qtd_estoque = coalesce(p_qtd_estoque, qtd_estoque),
        estoque_minimo = coalesce(p_estoque_minimo, estoque_minimo),
        valor_custo = coalesce(p_valor_custo, valor_custo),
        valor_venda = coalesce(p_valor_venda, valor_venda),
        status = case when coalesce(p_qtd_estoque, qtd_estoque, 0) = 0 then 'indisponivel' else 'disponivel' end
    where id = p_produto_id;
  return true;
end;
$$;

create or replace function public.library_set_work_active(p_obra_id uuid, p_ativo boolean)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  update public.obras set ativo = p_ativo where id = p_obra_id returning livro_id into v_livro_id;
  if not found then return false; end if;
  update public.catalogo_livros set ativo = exists(select 1 from public.obras where livro_id = v_livro_id and ativo is true), atualizado_em = now() where id = v_livro_id;
  return true;
end;
$$;

revoke all on function public.library_create_work(text, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.library_update_work(uuid, text, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.store_create_product(text, text, text, text, integer, integer, numeric, numeric, text) from public, anon;
revoke all on function public.store_update_product(uuid, text, text, text, text, integer, integer, numeric, numeric, text) from public, anon;
revoke all on function public.library_set_work_active(uuid, boolean) from public, anon;
grant execute on function public.library_create_work(text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.library_update_work(uuid, text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.store_create_product(text, text, text, text, integer, integer, numeric, numeric, text) to authenticated;
grant execute on function public.store_update_product(uuid, text, text, text, text, integer, integer, numeric, numeric, text) to authenticated;
grant execute on function public.library_set_work_active(uuid, boolean) to authenticated;

commit;
