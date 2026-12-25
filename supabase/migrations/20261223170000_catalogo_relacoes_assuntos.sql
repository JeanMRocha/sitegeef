begin;

create table public.catalogo_assunto_relacoes (
  id uuid primary key default gen_random_uuid(),
  assunto_id uuid not null references public.catalogo_assuntos(id) on delete cascade,
  relacionado_id uuid not null references public.catalogo_assuntos(id) on delete cascade,
  tipo text not null check (tipo in ('mais_amplo', 'relacionado', 'ver_tambem')),
  criado_por uuid not null references auth.users(id),
  criado_em timestamptz not null default now(),
  constraint catalogo_assunto_relacoes_sem_autovinculo check (assunto_id <> relacionado_id),
  unique (assunto_id, relacionado_id, tipo)
);

create index catalogo_assunto_relacoes_origem_idx on public.catalogo_assunto_relacoes (assunto_id, tipo);
create index catalogo_assunto_relacoes_destino_idx on public.catalogo_assunto_relacoes (relacionado_id, tipo);
alter table public.catalogo_assunto_relacoes enable row level security;
revoke all on public.catalogo_assunto_relacoes from anon, authenticated;
grant select on public.catalogo_assunto_relacoes to authenticated;
create policy catalogo_assunto_relacoes_biblioteca_read on public.catalogo_assunto_relacoes for select to authenticated
  using (public.can_access_library_module('biblioteca'));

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
  if p_tipo not in ('mais_amplo', 'relacionado', 'ver_tambem')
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
    if p_tipo in ('relacionado', 'ver_tambem') then
      insert into public.catalogo_assunto_relacoes (assunto_id, relacionado_id, tipo, criado_por)
      values (p_relacionado_id, p_assunto_id, p_tipo, auth.uid()) on conflict (assunto_id, relacionado_id, tipo) do nothing;
    end if;
  else
    delete from public.catalogo_assunto_relacoes where assunto_id = p_assunto_id and relacionado_id = p_relacionado_id and tipo = p_tipo;
    if p_tipo in ('relacionado', 'ver_tambem') then
      delete from public.catalogo_assunto_relacoes where assunto_id = p_relacionado_id and relacionado_id = p_assunto_id and tipo = p_tipo;
    end if;
  end if;
  return true;
end;
$$;

revoke all on function public.library_set_subject_relation(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.library_set_subject_relation(uuid, uuid, text, boolean) to authenticated;

commit;
