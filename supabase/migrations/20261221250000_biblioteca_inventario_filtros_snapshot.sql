begin;

alter table public.biblioteca_inventarios
  add column localizacao_id uuid references public.biblioteca_localizacoes(id) on delete set null,
  add column assunto_id uuid references public.catalogo_assuntos(id) on delete set null;

create index biblioteca_inventarios_localizacao_idx on public.biblioteca_inventarios (localizacao_id, iniciado_em desc);
create index biblioteca_inventarios_assunto_idx on public.biblioteca_inventarios (assunto_id, iniciado_em desc);

drop function public.biblioteca_inventario_iniciar(text, text);
create function public.biblioteca_inventario_iniciar(
  p_titulo text,
  p_observacao text default null,
  p_localizacao_id uuid default null,
  p_assunto_id uuid default null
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
  if p_localizacao_id is not null and not exists (
    select 1 from public.biblioteca_localizacoes where id = p_localizacao_id and ativo is true
  ) then
    raise exception 'Localização de inventário inválida ou inativa' using errcode = '22023';
  end if;
  if p_assunto_id is not null and not exists (
    select 1 from public.catalogo_assuntos where id = p_assunto_id and ativo is true
  ) then
    raise exception 'Assunto de inventário inválido ou inativo' using errcode = '22023';
  end if;

  insert into public.biblioteca_inventarios (titulo, iniciado_por, observacao, localizacao_id, assunto_id)
  values (btrim(p_titulo), auth.uid(), nullif(btrim(p_observacao), ''), p_localizacao_id, p_assunto_id)
  returning id into v_id;
  insert into public.biblioteca_inventario_itens (inventario_id, exemplar_id, codigo)
  select v_id, exemplar.id, exemplar.codigo
  from public.exemplares exemplar
  join public.obras obra on obra.id = exemplar.obra_id
  left join public.catalogo_livros livro on livro.id = obra.livro_id
  where (p_localizacao_id is null or exemplar.localizacao_id = p_localizacao_id)
    and (p_assunto_id is null or livro.assunto_principal_id = p_assunto_id)
  order by exemplar.codigo;
  update public.biblioteca_inventarios
  set total_snapshot = (select count(*) from public.biblioteca_inventario_itens where inventario_id = v_id)
  where id = v_id;
  return v_id;
end;
$$;

revoke all on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid) from public, anon;
grant execute on function public.biblioteca_inventario_iniciar(text, text, uuid, uuid) to authenticated;

commit;
