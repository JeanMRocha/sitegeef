begin;

alter table public.catalogo_livros
  add column edicao text check (edicao is null or char_length(btrim(edicao)) between 1 and 80),
  add column ano_publicacao integer check (ano_publicacao is null or ano_publicacao between 1000 and 2200),
  add column descricao_fisica text check (descricao_fisica is null or char_length(btrim(descricao_fisica)) between 1 and 240);

create function public.catalog_guard_publication_details()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is not null and not public.can_access_library_module('biblioteca') and (
    (tg_op = 'INSERT' and (new.edicao is not null or new.ano_publicacao is not null or new.descricao_fisica is not null))
    or (tg_op = 'UPDATE' and (
      new.edicao is distinct from old.edicao
      or new.ano_publicacao is distinct from old.ano_publicacao
      or new.descricao_fisica is distinct from old.descricao_fisica
    ))
  ) then
    raise insufficient_privilege using message = 'Apenas a Biblioteca pode alterar dados editoriais.';
  end if;
  return new;
end;
$$;
create trigger catalogo_livros_guard_publication_details
before insert or update of edicao, ano_publicacao, descricao_fisica on public.catalogo_livros
for each row execute function public.catalog_guard_publication_details();
revoke all on function public.catalog_guard_publication_details() from public, anon, authenticated;

create function public.library_set_work_publication_details(
  p_obra_id uuid,
  p_edicao text default null,
  p_ano_publicacao integer default null,
  p_descricao_fisica text default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_livro_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_edicao is not null and char_length(btrim(p_edicao)) not between 1 and 80 then
    raise exception 'Edição deve ter até 80 caracteres.' using errcode = '22023';
  end if;
  if p_ano_publicacao is not null and p_ano_publicacao not between 1000 and 2200 then
    raise exception 'Ano de publicação fora do intervalo permitido.' using errcode = '22023';
  end if;
  if p_descricao_fisica is not null and char_length(btrim(p_descricao_fisica)) not between 1 and 240 then
    raise exception 'Descrição física deve ter até 240 caracteres.' using errcode = '22023';
  end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  if v_livro_id is null then return false; end if;
  update public.catalogo_livros
  set edicao = nullif(btrim(p_edicao), ''),
      ano_publicacao = p_ano_publicacao,
      descricao_fisica = nullif(btrim(p_descricao_fisica), ''),
      atualizado_em = now()
  where id = v_livro_id;
  return found;
end;
$$;
revoke all on function public.library_set_work_publication_details(uuid, text, integer, text) from public, anon;
grant execute on function public.library_set_work_publication_details(uuid, text, integer, text) to authenticated;

commit;
