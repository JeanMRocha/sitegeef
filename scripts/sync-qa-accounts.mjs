import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const container = 'supabase_db_geef-biblioteca-local';
const envPath = path.resolve('.env');
const qaMdPath = path.resolve('.local-geef/QA_ACCOUNTS.md');
const beginMarker = '# === GEEF QA LOCAL ACCOUNTS (BEGIN) ===';
const endMarker = '# === GEEF QA LOCAL ACCOUNTS (END) ===';

function deterministicUuid(seed) {
  const bytes = createHash('sha256').update(`geef-local-qa:${seed}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

const allFlags = [
  'pode_escalas',
  'pode_biblioteca',
  'pode_livraria',
  'pode_financeiro',
  'pode_pessoas',
  'pode_publicar',
  'pode_mediunidade',
  'pode_atendimento',
  'pode_apse',
];

const dedicatedAccounts = [
  {
    envPrefix: 'GEEF_QA_ADMIN',
    email: 'qa-admin@geef.local',
    password: process.env.GEEF_QA_ADMIN_PASSWORD || 'GEEF-QA-Admin-2026!',
    name: 'QA Administrador Total',
    perfil: 'administrador',
    roleKey: 'perfil:administrador',
    flags: allFlags,
    vinculo: null,
    descricao: 'Acesso total (administrador)',
  },
  {
    envPrefix: 'GEEF_QA_PRESIDENTE',
    email: 'qa-presidente@geef.local',
    password: process.env.GEEF_QA_PRESIDENTE_PASSWORD || 'GEEF-QA-Presidente-2026!',
    name: 'QA Presidente',
    perfil: 'diretoria',
    roleKey: 'perfil:presidente',
    flags: ['pode_pessoas', 'pode_escalas', 'pode_publicar', 'pode_atendimento'],
    vinculo: 'dirigente',
    descricao: 'Direção institucional: departamentos FEB, funções, pessoas e atribuição de tarefas (perfil diretoria + papel RBAC presidente)',
  },
  {
    envPrefix: 'GEEF_QA_TESOUREIRO',
    email: 'qa-tesoureiro@geef.local',
    password: process.env.GEEF_QA_TESOUREIRO_PASSWORD || 'GEEF-QA-Tesoureiro-2026!',
    name: 'QA Tesoureiro',
    perfil: 'financeiro',
    roleKey: 'perfil:tesoureiro',
    flags: ['pode_financeiro'],
    vinculo: null,
    descricao: 'Gestão financeira, conciliação Stone e aprovação de aquisições (perfil financeiro + papel RBAC tesoureiro)',
  },
  {
    envPrefix: 'GEEF_QA_TAREFEIRO',
    email: 'qa-tarefeiro@geef.local',
    password: process.env.GEEF_QA_TAREFEIRO_PASSWORD || 'GEEF-QA-Tarefeiro-2026!',
    name: 'QA Tarefeiro 1',
    perfil: 'tarefeiro',
    roleKey: 'perfil:tarefeiro',
    flags: [],
    vinculo: 'tarefeiro',
    descricao: 'Trabalhador cadastrado com acesso à própria área e tarefas atribuídas',
  },
  {
    envPrefix: 'GEEF_QA_TAREFEIRO_2',
    email: 'qa-tarefeiro2@geef.local',
    password: process.env.GEEF_QA_TAREFEIRO_2_PASSWORD || 'GEEF-QA-Tarefeiro2-2026!',
    name: 'QA Tarefeiro 2',
    perfil: 'tarefeiro',
    roleKey: 'perfil:tarefeiro',
    flags: [],
    vinculo: 'tarefeiro',
    descricao: 'Segundo tarefeiro (isolamento entre tarefas)',
  },
];

const existingFixtures = [
  { envPrefix: 'GEEF_QA_BIBLIOTECA', email: 'fixture-biblioteca@geef.local', password: 'GEEF-QA-Local-2026!', perfil: 'bibliotecario' },
  { envPrefix: 'GEEF_QA_LIVRARIA', email: 'fixture-livraria@geef.local', password: 'GEEF-QA-Local-2026!', perfil: 'livraria' },
  { envPrefix: 'GEEF_QA_FINANCEIRO', email: 'fixture-financeiro@geef.local', password: 'GEEF-QA-Local-2026!', perfil: 'financeiro' },
  { envPrefix: 'GEEF_QA_ATENDIMENTO', email: 'fixture-atendimento@geef.local', password: 'GEEF-QA-Local-2026!', perfil: 'coord_atendimento' },
  { envPrefix: 'GEEF_QA_LEITOR', email: 'fixture-leitura@geef.local', password: 'GEEF-QA-Local-2026!', perfil: 'leitor' },
];

const statements = ['begin;'];

for (const account of dedicatedAccounts) {
  const userId = deterministicUuid(`user:${account.email}`);
  const personId = deterministicUuid(`person:${account.email}`);
  const metadata = {
    display_name: account.name,
    qa: true,
    qa_role: account.perfil,
  };
  const flagValues = allFlags.map((flag) => (account.flags.includes(flag) ? 'true' : 'false'));

  statements.push(`
    do $$
    declare
      v_user_id uuid;
      v_allowlist_id uuid;
      v_pessoa_id uuid;
    begin
      select id into v_user_id from auth.users where lower(email) = lower(${sql(account.email)}) limit 1;
      if v_user_id is null then
        v_user_id := ${sql(userId)}::uuid;
        insert into auth.users (
          instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
          confirmation_token, recovery_token, email_change, email_change_token_new,
          email_change_token_current, reauthentication_token, phone_change, phone_change_token,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
        ) values (
          '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated',
          ${sql(account.email)}, extensions.crypt(${sql(account.password)}, extensions.gen_salt('bf')), now(),
          '', '', '', '', '', '', '', '',
          '{"provider":"email","providers":["email"]}'::jsonb,
          ${sql(JSON.stringify(metadata))}::jsonb,
          now(), now(), false, false
        );
        insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
        values (${sql(account.email)}, v_user_id, ${sql(JSON.stringify({ sub: userId, email: account.email, email_verified: true }))}::jsonb, 'email', now(), now())
        on conflict do nothing;
      else
        update auth.users
          set encrypted_password = extensions.crypt(${sql(account.password)}, extensions.gen_salt('bf')),
              email_confirmed_at = coalesce(email_confirmed_at, now()),
              raw_user_meta_data = ${sql(JSON.stringify(metadata))}::jsonb,
              updated_at = now()
          where id = v_user_id;
      end if;

      select id into v_allowlist_id from public.pessoas_allowlist where lower(btrim(email)) = lower(${sql(account.email)}) limit 1;
      if v_allowlist_id is null then
        insert into public.pessoas_allowlist (nome, email, ativo)
        values (${sql(account.name)}, ${sql(account.email)}, true)
        returning id into v_allowlist_id;
      else
        update public.pessoas_allowlist set ativo = true, nome = ${sql(account.name)} where id = v_allowlist_id;
      end if;

      select id into v_pessoa_id from public.pessoas where lower(email) = lower(${sql(account.email)}) limit 1;
      if v_pessoa_id is null then
        v_pessoa_id := ${sql(personId)}::uuid;
        insert into public.pessoas (id, nome, email, status, allowlist_id)
        values (v_pessoa_id, ${sql(account.name)}, ${sql(account.email)}, 'ativo', v_allowlist_id);
      else
        update public.pessoas set nome = ${sql(account.name)}, status = 'ativo', allowlist_id = v_allowlist_id where id = v_pessoa_id;
      end if;

      ${account.vinculo ? `
      insert into public.pessoa_vinculos (pessoa_id, vinculo, desde)
      values (v_pessoa_id, ${sql(account.vinculo)}::tipo_vinculo, current_date)
      on conflict (pessoa_id, vinculo) do nothing;
      ` : ''}

      insert into public.profiles (id, nome_completo, email, updated_at)
      values (v_user_id, ${sql(account.name)}, ${sql(account.email)}, now())
      on conflict (id) do update set
        nome_completo = excluded.nome_completo,
        email = excluded.email,
        updated_at = excluded.updated_at;

      insert into public.usuarios_sistema (
        id, pessoa_id, perfil, ${allFlags.join(', ')}, criado_em
      ) values (
        v_user_id, v_pessoa_id, ${sql(account.perfil)}, ${flagValues.join(', ')}, now()
      )
      on conflict (id) do update set
        pessoa_id = excluded.pessoa_id,
        perfil = excluded.perfil,
        ${allFlags.map((flag) => `${flag} = excluded.${flag}`).join(', ')};

      insert into public.rbac_user_roles (user_id, role_id)
      select v_user_id, r.id from public.rbac_roles r where r.role_key = ${sql(account.roleKey)}
      on conflict do nothing;
    end $$;
  `);
}

statements.push('commit;');

const sqlPayload = statements.join('\n');
const result = spawnSync(
  'docker',
  ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
  { input: sqlPayload, encoding: 'utf8', windowsHide: true },
);

if (result.error || result.status !== 0) {
  console.error(result.stderr || result.stdout || result.error?.message);
  process.exit(result.status ?? 1);
}

const envLines = [
  beginMarker,
  '# Somente ambiente LOCAL (geef-biblioteca-local). Nunca usar em producao.',
  ...dedicatedAccounts.flatMap((account) => [
    `${account.envPrefix}_EMAIL=${account.email}`,
    `${account.envPrefix}_PASSWORD=${account.password}`,
  ]),
  ...existingFixtures.flatMap((account) => [
    `${account.envPrefix}_EMAIL=${account.email}`,
    `${account.envPrefix}_PASSWORD=${account.password}`,
  ]),
  endMarker,
];
const envBlock = envLines.join('\n');

let currentEnv = '';
try {
  currentEnv = await readFile(envPath, 'utf8');
} catch {
  currentEnv = '';
}

let updatedEnv;
if (currentEnv.includes(beginMarker) && currentEnv.includes(endMarker)) {
  const start = currentEnv.indexOf(beginMarker);
  const end = currentEnv.indexOf(endMarker) + endMarker.length;
  updatedEnv = `${currentEnv.slice(0, start)}${envBlock}${currentEnv.slice(end)}`;
} else {
  const separator = currentEnv.endsWith('\n') || currentEnv.length === 0 ? '' : '\n';
  updatedEnv = `${currentEnv}${separator}\n${envBlock}\n`;
}

await writeFile(envPath, updatedEnv, 'utf8');

const qaMdLines = [
  '# Contas QA locais GEEF',
  '',
  'Estas contas existem somente no Supabase local `geef-biblioteca-local`.',
  'As credenciais também foram sincronizadas no bloco demarcado do arquivo `.env` local (ignorado pelo Git).',
  '',
  '## Contas dedicadas com credenciais próprias',
  '',
  ...dedicatedAccounts.map(
    (account) => `- \`${account.email}\` (\`${account.perfil}\`): ${account.descricao}. Variáveis: \`${account.envPrefix}_EMAIL\` / \`${account.envPrefix}_PASSWORD\``,
  ),
  '',
  '## Fixtures de módulo (senha compartilhada: `GEEF-QA-Local-2026!`)',
  '',
  '- `fixture-admin@geef.local`: perfil administrador',
  '- `fixture-biblioteca@geef.local`: perfil bibliotecario',
  '- `fixture-livraria@geef.local`: perfil livraria',
  '- `fixture-financeiro@geef.local`: perfil financeiro',
  '- `fixture-atendimento@geef.local`: perfil coord_atendimento',
  '- `fixture-leitura@geef.local`: perfil leitor',
  '',
];
await writeFile(qaMdPath, qaMdLines.join('\n'), 'utf8');

console.log(`Contas QA locais sincronizadas (${dedicatedAccounts.length} dedicadas + ${existingFixtures.length} fixtures listadas no .env).`);
