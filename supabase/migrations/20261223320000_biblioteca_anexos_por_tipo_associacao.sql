begin;

alter table public.biblioteca_acervo_digital
  drop constraint biblioteca_acervo_digital_visibilidade_check;
alter table public.biblioteca_acervo_digital
  add constraint biblioteca_acervo_digital_visibilidade_check
  check (visibilidade in ('interno', 'publico', 'associados'));

create table public.biblioteca_acervo_digital_tipos_associacao (
  documento_id uuid not null references public.biblioteca_acervo_digital(id) on delete cascade,
  tipo_associacao_id uuid not null references public.biblioteca_tipos_associacao(id) on delete restrict,
  criado_em timestamptz not null default now(),
  primary key (documento_id, tipo_associacao_id)
);
create index biblioteca_acervo_digital_tipos_tipo_idx
  on public.biblioteca_acervo_digital_tipos_associacao (tipo_associacao_id, documento_id);

alter table public.biblioteca_acervo_digital_tipos_associacao enable row level security;
revoke all on public.biblioteca_acervo_digital_tipos_associacao from anon, authenticated;
grant select, insert, update, delete on public.biblioteca_acervo_digital_tipos_associacao to authenticated;
create policy biblioteca_acervo_digital_tipos_staff
  on public.biblioteca_acervo_digital_tipos_associacao for all to authenticated
  using (public.can_access_library_module('biblioteca'))
  with check (public.can_access_library_module('biblioteca'));

create or replace function public.biblioteca_pode_acessar_anexo_associado(p_documento_id uuid)
returns boolean
language plpgsql stable security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_pessoa_id uuid;
begin
  if auth.uid() is null then return false; end if;
  select usuario.pessoa_id into v_pessoa_id
  from public.usuarios_sistema usuario
  where usuario.id = auth.uid();
  if v_pessoa_id is null then return false; end if;
  return exists (
    select 1
    from public.biblioteca_acervo_digital documento
    join public.biblioteca_acervo_digital_tipos_associacao acesso
      on acesso.documento_id = documento.id
    join public.biblioteca_associacoes associacao
      on associacao.tipo_associacao_id = acesso.tipo_associacao_id
    join public.biblioteca_tipos_associacao tipo
      on tipo.id = associacao.tipo_associacao_id
    where documento.id = p_documento_id
      and documento.ativo is true
      and documento.publicado is true
      and documento.visibilidade = 'associados'
      and associacao.pessoa_id = v_pessoa_id
      and associacao.status = 'ativo'
      and associacao.inicio_em <= current_date
      and (associacao.fim_em is null or associacao.fim_em >= current_date)
  );
end;
$$;
revoke all on function public.biblioteca_pode_acessar_anexo_associado(uuid) from public, anon;
grant execute on function public.biblioteca_pode_acessar_anexo_associado(uuid) to authenticated;

create policy biblioteca_acervo_digital_associado_select
  on public.biblioteca_acervo_digital for select to authenticated
  using (
    ativo is true and publicado is true and visibilidade = 'associados'
    and public.biblioteca_pode_acessar_anexo_associado(id)
  );

create or replace function public.biblioteca_definir_tipos_acesso_anexo(
  p_documento_id uuid,
  p_tipos_associacao_id uuid[]
)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_visibilidade text;
  v_ids uuid[] := coalesce(p_tipos_associacao_id, '{}'::uuid[]);
  v_unicos uuid[];
  v_anteriores uuid[];
begin
  if not public.can_access_library_module('biblioteca') then
    raise insufficient_privilege using message = 'Acesso ao módulo Biblioteca necessário.';
  end if;
  select documento.visibilidade into v_visibilidade
  from public.biblioteca_acervo_digital documento
  where documento.id = p_documento_id
  for update;
  if not found then raise no_data_found using message = 'Documento digital não encontrado.'; end if;
  select coalesce(array_agg(distinct ids.item order by ids.item), '{}'::uuid[])
    into v_unicos from unnest(v_ids) as ids(item);
  if cardinality(v_unicos) <> cardinality(v_ids) then
    raise check_violation using message = 'Tipos de associação repetidos.';
  end if;
  if v_visibilidade = 'associados' and cardinality(v_unicos) = 0 then
    raise check_violation using message = 'Selecione ao menos um tipo de associação para este documento.';
  end if;
  if v_visibilidade <> 'associados' and cardinality(v_unicos) > 0 then
    raise check_violation using message = 'Tipos de associação só podem ser definidos para anexos de associados.';
  end if;
  select coalesce(array_agg(acesso.tipo_associacao_id), '{}'::uuid[])
    into v_anteriores
  from public.biblioteca_acervo_digital_tipos_associacao acesso
  where acesso.documento_id = p_documento_id;
  if cardinality(v_unicos) > 0 and exists (
    select 1 from unnest(v_unicos) as selecionado(tipo_id)
    where not exists (
      select 1 from public.biblioteca_tipos_associacao tipo
      where tipo.id = selecionado.tipo_id
        and (tipo.ativo is true or tipo.id = any(v_anteriores))
    )
  ) then
    raise check_violation using message = 'Um ou mais tipos de associação estão inativos ou não existem.';
  end if;
  delete from public.biblioteca_acervo_digital_tipos_associacao acesso
  where acesso.documento_id = p_documento_id;
  insert into public.biblioteca_acervo_digital_tipos_associacao (documento_id, tipo_associacao_id)
  select p_documento_id, ids.tipo_id from unnest(v_unicos) as ids(tipo_id);
  return true;
end;
$$;
revoke all on function public.biblioteca_definir_tipos_acesso_anexo(uuid, uuid[]) from public, anon;
grant execute on function public.biblioteca_definir_tipos_acesso_anexo(uuid, uuid[]) to authenticated;

commit;
