begin;

create table public.biblioteca_inventarios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(btrim(titulo)) between 2 and 160),
  estado text not null default 'em_andamento' check (estado in ('em_andamento', 'concluido', 'cancelado')),
  iniciado_por uuid not null references auth.users(id) on delete restrict,
  iniciado_em timestamptz not null default now(),
  concluido_por uuid references auth.users(id) on delete restrict,
  concluido_em timestamptz,
  total_snapshot integer not null default 0 check (total_snapshot >= 0),
  observacao text
);

create table public.biblioteca_inventario_itens (
  id uuid primary key default gen_random_uuid(),
  inventario_id uuid not null references public.biblioteca_inventarios(id) on delete restrict,
  exemplar_id uuid references public.exemplares(id) on delete restrict,
  codigo text not null,
  resultado text not null default 'pendente' check (resultado in ('pendente', 'localizado', 'nao_localizado', 'extra')),
  localizado_por uuid references auth.users(id) on delete set null,
  localizado_em timestamptz,
  observacao text,
  criado_em timestamptz not null default now(),
  unique (inventario_id, codigo)
);

create unique index biblioteca_inventario_item_exemplar_unique
  on public.biblioteca_inventario_itens (inventario_id, exemplar_id) where exemplar_id is not null;
create index biblioteca_inventarios_state_idx on public.biblioteca_inventarios (estado, iniciado_em desc);
create index biblioteca_inventario_itens_result_idx on public.biblioteca_inventario_itens (inventario_id, resultado);

alter table public.biblioteca_inventarios enable row level security;
alter table public.biblioteca_inventario_itens enable row level security;
revoke all on public.biblioteca_inventarios, public.biblioteca_inventario_itens from anon, authenticated;
grant select on public.biblioteca_inventarios, public.biblioteca_inventario_itens to authenticated;
create policy biblioteca_inventarios_staff_select on public.biblioteca_inventarios
  for select to authenticated using (public.has_system_permission('pode_biblioteca'));
create policy biblioteca_inventario_itens_staff_select on public.biblioteca_inventario_itens
  for select to authenticated using (public.has_system_permission('pode_biblioteca'));

create or replace function public.biblioteca_inventario_iniciar(p_titulo text, p_observacao text default null)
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
  insert into public.biblioteca_inventarios (titulo, iniciado_por, observacao)
  values (btrim(p_titulo), auth.uid(), nullif(btrim(p_observacao), '')) returning id into v_id;
  insert into public.biblioteca_inventario_itens (inventario_id, exemplar_id, codigo)
  select v_id, e.id, e.codigo from public.exemplares e order by e.codigo;
  update public.biblioteca_inventarios set total_snapshot = (select count(*) from public.biblioteca_inventario_itens where inventario_id = v_id) where id = v_id;
  return v_id;
end;
$$;

create or replace function public.biblioteca_inventario_registrar_codigo(p_inventario_id uuid, p_codigo text)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_codigo text := btrim(coalesce(p_codigo, '')); v_item public.biblioteca_inventario_itens%rowtype; v_exemplar_id uuid;
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  if v_codigo = '' or length(v_codigo) > 120 then raise exception 'Código inválido' using errcode = '22023'; end if;
  perform 1 from public.biblioteca_inventarios where id = p_inventario_id and estado = 'em_andamento' for update;
  if not found then raise exception 'Inventário inexistente ou encerrado' using errcode = '22023'; end if;
  select * into v_item from public.biblioteca_inventario_itens where inventario_id = p_inventario_id and codigo = v_codigo for update;
  if found then
    if v_item.resultado = 'extra' then
      update public.biblioteca_inventario_itens set localizado_por = auth.uid(), localizado_em = now()
      where id = v_item.id;
      return 'extra';
    end if;
    update public.biblioteca_inventario_itens set resultado = 'localizado', localizado_por = auth.uid(), localizado_em = now()
    where id = v_item.id;
    return 'localizado';
  end if;
  select id into v_exemplar_id from public.exemplares where codigo = v_codigo;
  insert into public.biblioteca_inventario_itens (inventario_id, exemplar_id, codigo, resultado, localizado_por, localizado_em)
  values (p_inventario_id, v_exemplar_id, v_codigo, 'extra', auth.uid(), now());
  return 'extra';
end;
$$;

create or replace function public.biblioteca_inventario_encerrar(p_inventario_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null or not public.has_system_permission('pode_biblioteca') then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;
  perform 1 from public.biblioteca_inventarios where id = p_inventario_id and estado = 'em_andamento' for update;
  if not found then raise exception 'Inventário inexistente ou encerrado' using errcode = '22023'; end if;
  update public.biblioteca_inventario_itens set resultado = 'nao_localizado'
  where inventario_id = p_inventario_id and resultado = 'pendente';
  update public.biblioteca_inventarios set estado = 'concluido', concluido_por = auth.uid(), concluido_em = now()
  where id = p_inventario_id;
end;
$$;

revoke all on function public.biblioteca_inventario_iniciar(text, text) from public, anon;
revoke all on function public.biblioteca_inventario_registrar_codigo(uuid, text) from public, anon;
revoke all on function public.biblioteca_inventario_encerrar(uuid) from public, anon;
grant execute on function public.biblioteca_inventario_iniciar(text, text) to authenticated;
grant execute on function public.biblioteca_inventario_registrar_codigo(uuid, text) to authenticated;
grant execute on function public.biblioteca_inventario_encerrar(uuid) to authenticated;

commit;
