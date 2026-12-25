begin;

alter table public.catalogo_livros
  add column classificacao text check (classificacao is null or char_length(btrim(classificacao)) between 1 and 80),
  add column numero_chamada text check (numero_chamada is null or char_length(btrim(numero_chamada)) between 1 and 120);

create or replace function public.catalog_guard_publication_details()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is not null and not public.can_access_library_module('biblioteca') and (
    (tg_op = 'INSERT' and (new.edicao is not null or new.ano_publicacao is not null or new.descricao_fisica is not null or new.classificacao is not null or new.numero_chamada is not null))
    or (tg_op = 'UPDATE' and (
      new.edicao is distinct from old.edicao
      or new.ano_publicacao is distinct from old.ano_publicacao
      or new.descricao_fisica is distinct from old.descricao_fisica
      or new.classificacao is distinct from old.classificacao
      or new.numero_chamada is distinct from old.numero_chamada
    ))
  ) then
    raise insufficient_privilege using message = 'Apenas a Biblioteca pode alterar dados editoriais.';
  end if;
  return new;
end;
$$;
drop trigger catalogo_livros_guard_publication_details on public.catalogo_livros;
create trigger catalogo_livros_guard_publication_details
before insert or update of edicao, ano_publicacao, descricao_fisica, classificacao, numero_chamada on public.catalogo_livros
for each row execute function public.catalog_guard_publication_details();

drop function public.library_set_work_publication_details(uuid, text, integer, text);
create function public.library_set_work_publication_details(
  p_obra_id uuid,
  p_edicao text default null,
  p_ano_publicacao integer default null,
  p_descricao_fisica text default null,
  p_classificacao text default null,
  p_numero_chamada text default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_livro_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  if p_edicao is not null and char_length(btrim(p_edicao)) not between 1 and 80 then raise exception 'Edição deve ter até 80 caracteres.' using errcode = '22023'; end if;
  if p_ano_publicacao is not null and p_ano_publicacao not between 1000 and 2200 then raise exception 'Ano de publicação fora do intervalo permitido.' using errcode = '22023'; end if;
  if p_descricao_fisica is not null and char_length(btrim(p_descricao_fisica)) not between 1 and 240 then raise exception 'Descrição física deve ter até 240 caracteres.' using errcode = '22023'; end if;
  if p_classificacao is not null and char_length(btrim(p_classificacao)) not between 1 and 80 then raise exception 'Classificação deve ter até 80 caracteres.' using errcode = '22023'; end if;
  if p_numero_chamada is not null and char_length(btrim(p_numero_chamada)) not between 1 and 120 then raise exception 'Número de chamada deve ter até 120 caracteres.' using errcode = '22023'; end if;
  select livro_id into v_livro_id from public.obras where id = p_obra_id;
  if v_livro_id is null then return false; end if;
  update public.catalogo_livros
  set edicao = nullif(btrim(p_edicao), ''), ano_publicacao = p_ano_publicacao,
      descricao_fisica = nullif(btrim(p_descricao_fisica), ''),
      classificacao = nullif(btrim(p_classificacao), ''), numero_chamada = nullif(btrim(p_numero_chamada), ''),
      atualizado_em = now()
  where id = v_livro_id;
  return found;
end;
$$;
revoke all on function public.library_set_work_publication_details(uuid, text, integer, text, text, text) from public, anon;
grant execute on function public.library_set_work_publication_details(uuid, text, integer, text, text, text) to authenticated;

commit;
