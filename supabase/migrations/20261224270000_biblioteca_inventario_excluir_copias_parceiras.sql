begin;

create or replace function public.biblioteca_inventario_iniciar(
  p_titulo text, p_observacao text default null, p_localizacao_id uuid default null,
  p_assunto_id uuid default null, p_situacao_exemplar text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_titulo, ''))) not between 2 and 160 then
    raise exception 'Informe um título entre 2 e 160 caracteres' using errcode = '22023';
  end if;
  if p_localizacao_id is not null and not exists (select 1 from public.biblioteca_localizacoes where id = p_localizacao_id and ativo) then
    raise exception 'Localização de inventário inválida ou inativa' using errcode = '22023';
  end if;
  if p_assunto_id is not null and not exists (select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo) then
    raise exception 'Assunto de inventário inválido' using errcode = '22023';
  end if;
  if p_situacao_exemplar is not null and not exists (select 1 from public.biblioteca_situacoes_exemplares where codigo = p_situacao_exemplar and ativo) then
    raise exception 'Situação de exemplar inválida' using errcode = '22023';
  end if;
  insert into public.biblioteca_inventarios (titulo, iniciado_por, observacao, localizacao_id, assunto_id, situacao_exemplar)
  values (btrim(p_titulo), auth.uid(), nullif(btrim(p_observacao), ''), p_localizacao_id, p_assunto_id, p_situacao_exemplar)
  returning id into v_id;
  insert into public.biblioteca_inventario_itens (inventario_id, exemplar_id, codigo)
  select v_id, exemplar.id, exemplar.codigo
  from public.exemplares exemplar
  join public.obras obra on obra.id = exemplar.obra_id
  left join public.catalogo_livros livro on livro.id = obra.livro_id
  left join public.biblioteca_situacoes_exemplares situacao on situacao.codigo = exemplar.situacao
  where (p_localizacao_id is null or exemplar.localizacao_id = p_localizacao_id)
    and (p_assunto_id is null or public.biblioteca_livro_tem_assunto(livro.id, p_assunto_id))
    and (p_situacao_exemplar is null or exemplar.situacao = p_situacao_exemplar)
    and coalesce(situacao.ignorar_inventario, false) is false
    and not exists (
      select 1 from public.biblioteca_interbibliotecas_copias copia
      where copia.exemplar_id = exemplar.id and copia.devolvido_em is null
    )
  order by exemplar.codigo;
  update public.biblioteca_inventarios set total_snapshot = (
    select count(*) from public.biblioteca_inventario_itens where inventario_id = v_id
  ) where id = v_id;
  return v_id;
end;
$$;
revoke all on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) from public, anon;
grant execute on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid, text) to authenticated;

commit;
