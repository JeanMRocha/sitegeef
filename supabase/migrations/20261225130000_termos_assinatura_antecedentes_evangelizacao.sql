begin;

-- 1) Permissão RBAC para auditoria restrita de antecedentes criminais (Evangelização Infantil)
insert into public.rbac_permissions (permission_key, nome, modulo)
values ('pode_auditar_antecedentes', 'Auditar antecedentes criminais da Evangelização', 'geef')
on conflict (permission_key) do nothing;

insert into public.rbac_role_permissions (role_id, permission_id)
select r.id, p.id
from public.rbac_roles r
join public.rbac_permissions p on p.permission_key = 'pode_auditar_antecedentes'
where r.role_key in ('perfil:administrador', 'perfil:presidente')
on conflict do nothing;

-- 2) Modelos institucionais versionáveis (resumos estruturados; texto oficial revisável pela diretoria)
alter table public.documentos_modelo
  add column if not exists codigo text unique,
  add column if not exists exige_assinatura boolean not null default true,
  add column if not exists validade_dias integer check (validade_dias is null or validade_dias > 0);

insert into public.documentos_modelo (codigo, tipo, titulo, versao, conteudo, ativo, exige_assinatura, validade_dias)
values
  (
    'TERMO_VOLUNTARIADO_GEEF',
    'termo_voluntariado',
    'Termo de Adesão ao Serviço Voluntário',
    '2026.1',
    'Modelo institucional de adesão ao serviço voluntário do Grupo Espírita Elias Francis (Lei 9.608/1998), a ser revisado e aprovado pela Diretoria.',
    true,
    true,
    365
  ),
  (
    'AUTH_IMAGEM_VOZ_ADULTO',
    'autorizacao_imagem',
    'Autorização de Uso de Imagem e Voz (Adulto)',
    '2026.1',
    'Autorização LGPD para registro e divulgação institucional de imagem e voz em reuniões, palestras e eventos do GEEF, revogável a qualquer momento pelo titular.',
    true,
    true,
    730
  ),
  (
    'AUTH_IMAGEM_VOZ_MENOR',
    'autorizacao_imagem_menor',
    'Autorização de Uso de Imagem e Voz (Menor — Responsável Legal)',
    '2026.1',
    'Autorização LGPD assinada por responsável legal para atividades institucionais com crianças e jovens, revogável a qualquer momento.',
    true,
    true,
    365
  ),
  (
    'CIENCIA_EVANGELIZACAO_ANTECEDENTES',
    'ciencia_evangelizacao',
    'Ciência de Requisitos — Evangelização Infantil',
    '2026.1',
    'Termo de ciência das orientações de proteção à infância e apresentação periódica de certidão de antecedentes criminais para atuação na Evangelização Infantil.',
    true,
    true,
    365
  )
on conflict (codigo) do nothing;

-- Permitir leitura dos modelos ativos por usuários autenticados para assinatura em /minha-area
alter table public.documentos_modelo enable row level security;
revoke all on public.documentos_modelo from anon;
grant select on public.documentos_modelo to authenticated;
drop policy if exists documentos_modelo_read_active on public.documentos_modelo;
create policy documentos_modelo_read_active
  on public.documentos_modelo for select to authenticated
  using (ativo is true or public.has_system_permission('pode_pessoas'));

-- 3) Assinatura digital versionada e auditada em termos_assinados
alter table public.termos_assinados
  add column if not exists aceite_digital boolean not null default false,
  add column if not exists assinado_por_user_id uuid references auth.users(id) on delete set null,
  add column if not exists assinado_em timestamptz,
  add column if not exists versao_modelo text,
  add column if not exists hash_conteudo text;

alter table public.termos_assinados enable row level security;
revoke all on public.termos_assinados from anon;
grant select on public.termos_assinados to authenticated;
drop policy if exists termos_assinados_own_or_admin_select on public.termos_assinados;
create policy termos_assinados_own_or_admin_select
  on public.termos_assinados for select to authenticated
  using (
    public.has_system_permission('pode_pessoas')
    or exists (
      select 1 from public.usuarios_sistema u
      where u.id = auth.uid() and u.pessoa_id = termos_assinados.pessoa_id
    )
  );

create or replace function public.titular_assinar_termo(
  p_modelo_id uuid,
  p_finalidade_consentimento text default null,
  p_canal_autorizado text default 'site'
)
returns public.termos_assinados
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions
as $$
declare
  v_pessoa_id uuid;
  v_modelo public.documentos_modelo%rowtype;
  v_termo public.termos_assinados%rowtype;
  v_hash text;
  v_validade date;
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'Autenticação necessária.';
  end if;

  select pessoa_id into v_pessoa_id from public.usuarios_sistema where id = auth.uid();
  if v_pessoa_id is null then
    raise check_violation using message = 'Seu usuário precisa estar vinculado a uma pessoa cadastrada.';
  end if;

  select * into v_modelo from public.documentos_modelo where id = p_modelo_id and ativo is true;
  if not found then
    raise check_violation using message = 'Modelo de termo não encontrado ou inativo.';
  end if;

  v_hash := encode(
    extensions.digest(
      coalesce(v_modelo.conteudo, '') || '|' || v_modelo.titulo || '|' || coalesce(v_modelo.versao, '1'),
      'sha256'
    ),
    'hex'
  );
  v_validade := case
    when v_modelo.validade_dias is not null then current_date + v_modelo.validade_dias
    else null
  end;

  insert into public.termos_assinados (
    pessoa_id, modelo_id, data_assinatura, validade, status,
    aceite_digital, assinado_por_user_id, assinado_em, versao_modelo, hash_conteudo
  ) values (
    v_pessoa_id, v_modelo.id, current_date, v_validade, 'ativo',
    true, auth.uid(), now(), coalesce(v_modelo.versao, '1'), v_hash
  ) returning * into v_termo;

  if nullif(btrim(p_finalidade_consentimento), '') is not null then
    insert into public.consentimentos_lgpd (
      pessoa_id, finalidade, base_legal, canal_autorizado, status, data_consentimento
    ) values (
      v_pessoa_id, btrim(p_finalidade_consentimento), 'consentimento',
      coalesce(nullif(btrim(p_canal_autorizado), ''), 'site'), 'ativo', now()
    );
  end if;

  return v_termo;
end;
$$;
revoke all on function public.titular_assinar_termo(uuid, text, text) from public, anon;
grant execute on function public.titular_assinar_termo(uuid, text, text) to authenticated;

-- 4) Antecedentes criminais (Evangelização Infantil / professoras) com histórico imutável e RLS estrita
create table if not exists public.evangelizacao_antecedentes (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.pessoas(id) on delete restrict,
  orgao_emissor text not null check (char_length(btrim(orgao_emissor)) between 2 and 160),
  protocolo text check (protocolo is null or char_length(btrim(protocolo)) <= 120),
  data_emissao date not null,
  data_validade date not null,
  status text not null check (status in ('valido', 'a_vencer', 'vencido', 'em_revisao', 'rejeitado')),
  arquivo_path text check (arquivo_path is null or char_length(btrim(arquivo_path)) <= 500),
  observacao_restrita text check (observacao_restrita is null or char_length(observacao_restrita) <= 1000),
  registrado_por uuid not null references auth.users(id) on delete restrict,
  criado_em timestamptz not null default now(),
  constraint evangelizacao_antecedentes_validade_check check (data_validade >= data_emissao)
);

create index if not exists evangelizacao_antecedentes_pessoa_criado_idx
  on public.evangelizacao_antecedentes (pessoa_id, criado_em desc);
create index if not exists evangelizacao_antecedentes_validade_idx
  on public.evangelizacao_antecedentes (status, data_validade);

alter table public.evangelizacao_antecedentes enable row level security;
revoke all on public.evangelizacao_antecedentes from anon, authenticated;
grant select on public.evangelizacao_antecedentes to authenticated;

drop policy if exists evangelizacao_antecedentes_audit_select on public.evangelizacao_antecedentes;
create policy evangelizacao_antecedentes_audit_select
  on public.evangelizacao_antecedentes for select to authenticated
  using (public.has_system_permission('pode_auditar_antecedentes'));

create or replace function public.evangelizacao_antecedentes_imutavel()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'O histórico de antecedentes criminais é imutável; registre uma nova certidão em vez de excluir.';
end;
$$;

drop trigger if exists evangelizacao_antecedentes_no_delete on public.evangelizacao_antecedentes;
create trigger evangelizacao_antecedentes_no_delete
  before delete on public.evangelizacao_antecedentes
  for each row execute function public.evangelizacao_antecedentes_imutavel();

create or replace function public.evangelizacao_registrar_antecedente(
  p_pessoa_id uuid,
  p_orgao_emissor text,
  p_data_emissao date,
  p_data_validade date,
  p_status text default 'valido',
  p_protocolo text default null,
  p_arquivo_path text default null,
  p_observacao_restrita text default null
)
returns public.evangelizacao_antecedentes
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_row public.evangelizacao_antecedentes%rowtype;
  v_status text;
begin
  if auth.uid() is null or not public.has_system_permission('pode_auditar_antecedentes') then
    raise insufficient_privilege using message = 'Permissão restrita para auditar antecedentes criminais.';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa_id) then
    raise check_violation using message = 'Pessoa não encontrada.';
  end if;
  if nullif(btrim(p_orgao_emissor), '') is null then
    raise check_violation using message = 'Informe o órgão emissor.';
  end if;
  if p_data_emissao is null or p_data_validade is null or p_data_validade < p_data_emissao then
    raise check_violation using message = 'Datas de emissão e validade inválidas.';
  end if;
  if p_status not in ('valido', 'a_vencer', 'vencido', 'em_revisao', 'rejeitado') then
    raise check_violation using message = 'Status inválido.';
  end if;

  v_status := p_status;
  if p_status = 'valido' then
    if p_data_validade < current_date then
      v_status := 'vencido';
    elsif p_data_validade <= current_date + 30 then
      v_status := 'a_vencer';
    end if;
  end if;

  insert into public.evangelizacao_antecedentes (
    pessoa_id, orgao_emissor, protocolo, data_emissao, data_validade,
    status, arquivo_path, observacao_restrita, registrado_por
  ) values (
    p_pessoa_id, btrim(p_orgao_emissor), nullif(btrim(p_protocolo), ''),
    p_data_emissao, p_data_validade, v_status,
    nullif(btrim(p_arquivo_path), ''), nullif(btrim(p_observacao_restrita), ''), auth.uid()
  ) returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.evangelizacao_registrar_antecedente(uuid, text, date, date, text, text, text, text) from public, anon;
grant execute on function public.evangelizacao_registrar_antecedente(uuid, text, date, date, text, text, text, text) to authenticated;

commit;
