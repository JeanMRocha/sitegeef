begin;

create or replace function public.library_set_work_authorities(
  p_obra_id uuid,
  p_autor_ids uuid[] default '{}',
  p_editora_id uuid default null,
  p_assunto_id uuid default null
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_livro_id uuid;
  v_primary_author text;
  v_publisher text;
  v_subject text;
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
  if exists (select 1 from unnest(v_ids) escolha(id)
    left join public.catalogo_autores autor on autor.id = escolha.id and autor.ativo
    where autor.id is null) then
    raise exception 'Autor não existe ou está inativo' using errcode = '22023';
  end if;
  if p_editora_id is not null and not exists(select 1 from public.catalogo_editoras where id = p_editora_id and ativo) then
    raise exception 'Editora não existe ou está inativa' using errcode = '22023';
  end if;
  if p_assunto_id is not null and not exists(select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo) then
    raise exception 'Assunto não existe ou está inativo' using errcode = '22023';
  end if;
  select autor.nome into v_primary_author from public.catalogo_autores autor
    where autor.id = v_ids[1] and autor.ativo;
  select editora.nome into v_publisher from public.catalogo_editoras editora where editora.id = p_editora_id;
  select assunto.nome into v_subject from public.catalogo_assuntos assunto where assunto.id = p_assunto_id;
  update public.catalogo_livros set autor = v_primary_author, editora = v_publisher, categoria = v_subject,
    atualizado_em = now() where id = v_livro_id;
  delete from public.catalogo_livro_autores where livro_id = v_livro_id and papel = 'autor';
  insert into public.catalogo_livro_autores (livro_id, autor_id, ordem, papel)
    select v_livro_id, escolhido.id, escolhido.ordem::smallint, 'autor'
    from unnest(v_ids) with ordinality escolhido(id, ordem)
    on conflict (livro_id, autor_id, papel) do update set ordem = excluded.ordem;
  return true;
end;
$$;

revoke all on function public.library_set_work_authorities(uuid, uuid[], uuid, uuid) from public, anon;
grant execute on function public.library_set_work_authorities(uuid, uuid[], uuid, uuid) to authenticated;

commit;
