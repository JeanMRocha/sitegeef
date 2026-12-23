import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('.local-geef');
const snapshotDir = path.join(root, 'snapshot', 'public');
const manifest = JSON.parse(await readFile(path.join(root, 'snapshot', 'manifest.json'), 'utf8'));
if (manifest.source_project_ref !== 'nycgpokqlmrfzegjlrwa' || manifest.sanitized !== true) {
  throw new Error('Snapshot precisa ser do projeto GEEF e estar sanitizado.');
}

const tableOrder = [
  'pessoas_allowlist', 'instituicao', 'centros_custo', 'cursos_estudo',
  'funcoes', 'plano_contas', 'temas_doutrinarios', 'pessoas', 'departamentos',
  'instituicao_contato_tipos', 'instituicao_contatos', 'musicas',
  'musica_creditos', 'musica_sessoes', 'musica_partes', 'musica_passes',
  'ops_events', 'lgpd_registros', 'lgpd_solicitacoes', 'profiles',
  'usuarios_sistema',
];
const data = new Map();
for (const table of tableOrder) {
  const rows = JSON.parse(await readFile(path.join(snapshotDir, `${table}.json`), 'utf8'));
  if (rows.length !== manifest.tables[table]) throw new Error(`Contagem inválida: ${table}`);
  data.set(table, rows);
}

const password = 'GEEF-QA-Local-2026!';
const qaReaderPersonId = data.get('pessoas').find((person) => person.status === 'ativo')?.id ?? null;
if (!qaReaderPersonId) throw new Error('Snapshot QA precisa de ao menos uma pessoa ativa para testar reservas como leitor.');
const accounts = new Map();
const systemRoles = new Map(data.get('usuarios_sistema').map((row) => [row.id, row.perfil]));
for (const table of ['profiles', 'usuarios_sistema', 'lgpd_registros', 'lgpd_solicitacoes']) {
  for (const row of data.get(table)) {
    if (row.id && ['profiles', 'usuarios_sistema'].includes(table)) {
      const role = systemRoles.get(row.id) ?? 'auditoria';
      accounts.set(row.id, { email: `snapshot-${row.id.slice(0, 8)}@geef.local`, role });
    }
    if (row.user_id) accounts.set(row.user_id, { email: `snapshot-${row.user_id.slice(0, 8)}@geef.local`, role: systemRoles.get(row.user_id) ?? 'auditoria' });
  }
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function fixtureUuid(email) {
  const bytes = createHash('sha256').update(`geef-local-fixture:${email}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const value = bytes.toString('hex');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

const fixtureRoles = [
  { email: 'fixture-admin@geef.local', name: 'QA Administrador', role: 'administrador', flags: ['pode_escalas', 'pode_biblioteca', 'pode_livraria', 'pode_financeiro', 'pode_pessoas', 'pode_publicar', 'pode_mediunidade', 'pode_atendimento', 'pode_apse'] },
  { email: 'fixture-biblioteca@geef.local', name: 'QA Biblioteca', role: 'bibliotecario', flags: ['pode_biblioteca'] },
  { email: 'fixture-livraria@geef.local', name: 'QA Livraria', role: 'livraria', flags: ['pode_livraria'] },
  { email: 'fixture-financeiro@geef.local', name: 'QA Financeiro', role: 'financeiro', flags: ['pode_financeiro'] },
  { email: 'fixture-atendimento@geef.local', name: 'QA Atendimento', role: 'coord_atendimento', flags: ['pode_atendimento'] },
  { email: 'fixture-leitura@geef.local', name: 'QA Leitura', role: 'leitor', flags: [] },
];
for (const fixture of fixtureRoles) {
  fixture.id = fixtureUuid(fixture.email);
  accounts.set(fixture.id, { email: fixture.email, role: fixture.role, name: fixture.name, flags: fixture.flags });
}

const statements = [
  '-- Generated only from sanitized .local-geef snapshot. Never apply remotely.',
  'begin;',
  "delete from auth.identities where user_id in (select id from auth.users where email like 'snapshot-%@geef.local' or email like 'fixture-%@geef.local');",
  "delete from auth.users where email like 'snapshot-%@geef.local' or email like 'fixture-%@geef.local';",
  `do $$ declare table_list text; begin select string_agg(format('%I.%I', schemaname, tablename), ', ') into table_list from pg_tables where schemaname = 'public'; if table_list is not null then execute 'truncate table ' || table_list || ' restart identity cascade'; end if; end $$;`,
  'insert into public.biblioteca_configuracoes (id) values (true) on conflict (id) do nothing;',
  "insert into public.biblioteca_situacoes_exemplares (codigo, nome, impede_emprestimo, ignorar_inventario, controlado_circulacao, sistema) values ('disponivel', 'Disponível', false, false, false, true), ('emprestado', 'Emprestado', true, false, true, true), ('reservado', 'Reservado', true, false, true, true), ('danificado', 'Danificado', true, false, false, true), ('perdido', 'Perdido', true, true, false, true), ('interbiblioteca', 'Em empréstimo interbibliotecas', true, false, true, true), ('interbiblioteca_devolvida', 'Devolvido à instituição parceira', true, true, false, true) on conflict (codigo) do nothing;",
  "insert into public.biblioteca_periodicidades_seriados (codigo, nome, unidade, quantidade, sistema) values ('semanal', 'Semanal', 'semana', 1, true), ('quinzenal', 'Quinzenal', 'semana', 2, true), ('mensal', 'Mensal', 'mes', 1, true), ('bimestral', 'Bimestral', 'mes', 2, true), ('trimestral', 'Trimestral', 'mes', 3, true), ('semestral', 'Semestral', 'mes', 6, true), ('anual', 'Anual', 'ano', 1, true) on conflict (codigo) do nothing;",
  "insert into public.catalogo_tipos_materiais (nome) values ('Livro'), ('Revista'), ('Periódico'), ('Folheto'), ('Material audiovisual'), ('Outro') on conflict (nome_normalizado) do nothing;",
  "insert into public.catalogo_idiomas (nome) values ('Português') on conflict (nome_normalizado) do nothing;",
];

for (const [id, account] of accounts) {
  const metadata = { display_name: account.name ?? `Conta QA ${id.slice(0, 8)}`, qa: true, source: 'sanitized-local-snapshot' };
  statements.push(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, reauthentication_token, phone_change, phone_change_token, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous) values ('00000000-0000-0000-0000-000000000000', ${sql(id)}, 'authenticated', 'authenticated', ${sql(account.email)}, extensions.crypt(${sql(password)}, extensions.gen_salt('bf')), now(), '', '', '', '', '', '', '', '', '{"provider":"email","providers":["email"]}'::jsonb, ${sql(JSON.stringify(metadata))}::jsonb, now(), now(), false, false);`);
  statements.push(`insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at) values (${sql(account.email)}, ${sql(id)}, ${sql(JSON.stringify({ sub: id, email: account.email, email_verified: true }))}::jsonb, 'email', now(), now());`);
}

for (const table of tableOrder) {
  const payload = JSON.stringify(data.get(table));
  const upsert = table === 'profiles'
    ? ' on conflict (id) do update set nome_completo = excluded.nome_completo, email = excluded.email, avatar_url = excluded.avatar_url, updated_at = excluded.updated_at'
    : '';
  statements.push(`insert into public.${table} select * from jsonb_populate_recordset(null::public.${table}, ${sql(payload)}::jsonb)${upsert};`);
}

for (const account of accounts.values()) {
  const name = account.name ?? `Conta QA ${account.email.split('@')[0]}`;
  statements.push(`insert into public.pessoas_allowlist (nome, email, ativo) select ${sql(name)}, ${sql(account.email)}, true where not exists (select 1 from public.pessoas_allowlist where lower(btrim(email)) = lower(${sql(account.email)}));`);
}

for (const fixture of fixtureRoles) {
  const permissionColumns = ['pode_escalas', 'pode_biblioteca', 'pode_livraria', 'pode_financeiro', 'pode_pessoas', 'pode_publicar', 'pode_mediunidade', 'pode_atendimento', 'pode_apse'];
  const flags = permissionColumns.map((flag) => fixture.flags.includes(flag) ? 'true' : 'false');
  const pessoaId = fixture.role === 'leitor' ? sql(qaReaderPersonId) : 'null';
  statements.push(`insert into public.profiles (id, nome_completo, email, updated_at) values (${sql(fixture.id)}, ${sql(fixture.name)}, ${sql(fixture.email)}, now()) on conflict (id) do update set nome_completo = excluded.nome_completo, email = excluded.email, updated_at = excluded.updated_at;`);
  statements.push(`insert into public.usuarios_sistema (id, pessoa_id, perfil, ${permissionColumns.join(', ')}, criado_em) values (${sql(fixture.id)}, ${pessoaId}, ${sql(fixture.role)}, ${flags.join(', ')}, now());`);
}

const reportBookId = fixtureUuid('fixture-biblioteca-report-book');
const reportWorkId = fixtureUuid('fixture-biblioteca-report-work');
const reportCopyId = fixtureUuid('fixture-biblioteca-report-copy');
const reportLoanId = fixtureUuid('fixture-biblioteca-report-loan');
const reportMemberPersonId = fixtureUuid('fixture-biblioteca-report-member');
const reportUnassociatedPersonId = fixtureUuid('fixture-biblioteca-report-unassociated-member');
statements.push(`insert into public.pessoas_allowlist (nome, email, ativo) select 'Leitor Associado QA', 'leitor-associado@geef.local', true where not exists (select 1 from public.pessoas_allowlist where lower(btrim(email)) = 'leitor-associado@geef.local');`);
statements.push(`insert into public.pessoas_allowlist (nome, email, ativo) select 'Leitor sem associação QA', 'leitor-sem-associacao@geef.local', true where not exists (select 1 from public.pessoas_allowlist where lower(btrim(email)) = 'leitor-sem-associacao@geef.local');`);
statements.push(`insert into public.pessoas (id, nome, email, status, allowlist_id) select ${sql(reportMemberPersonId)}, 'Leitor Associado QA', allowlist.email, 'ativo', allowlist.id from public.pessoas_allowlist allowlist where lower(btrim(allowlist.email)) = 'leitor-associado@geef.local' and allowlist.ativo on conflict (id) do update set nome = excluded.nome, email = excluded.email, status = excluded.status, allowlist_id = excluded.allowlist_id;`);
statements.push(`insert into public.pessoas (id, nome, email, status, allowlist_id) select ${sql(reportUnassociatedPersonId)}, 'Leitor sem associação QA', allowlist.email, 'ativo', allowlist.id from public.pessoas_allowlist allowlist where lower(btrim(allowlist.email)) = 'leitor-sem-associacao@geef.local' and allowlist.ativo on conflict (id) do update set nome = excluded.nome, email = excluded.email, status = excluded.status, allowlist_id = excluded.allowlist_id;`);
const readerAssociationTypeId = fixtureUuid('fixture-reader-association-type');
const readerAssociationId = fixtureUuid('fixture-reader-association');
statements.push(`insert into public.biblioteca_tipos_associacao (id, nome, descricao, ativo) values (${sql(readerAssociationTypeId)}, 'Leitor QA', 'Associação sintética para o portal privado.', true);`);
statements.push(`insert into public.biblioteca_associacoes (id, pessoa_id, tipo_associacao_id, status, inicio_em, fim_em) values (${sql(readerAssociationId)}, ${sql(qaReaderPersonId)}, ${sql(readerAssociationTypeId)}, 'ativo', current_date - 30, current_date + 335);`);
statements.push(`insert into public.catalogo_livros (id, titulo, autor, editora, categoria, capa_url, ativo) values (${sql(reportBookId)}, 'Acervo sintético de QA', 'Equipe QA GEEF', 'GEEF QA', 'QA', '/brand/logo-oficial-transparent.png', true);`);
statements.push(`insert into public.catalogo_identificadores (livro_id, tipo, valor) values (${sql(reportBookId)}, 'outro', 'GEEF-QA-ALT-2026') on conflict (tipo, valor_normalizado) do nothing;`);
statements.push(`insert into public.obras (id, livro_id, titulo, autor, editora, categoria, capa_url, ativo) values (${sql(reportWorkId)}, ${sql(reportBookId)}, 'Acervo sintético de QA', 'Equipe QA GEEF', 'GEEF QA', 'QA', '/brand/logo-oficial-transparent.png', true);`);
statements.push(`insert into public.exemplares (id, obra_id, codigo, situacao, localizacao) values (${sql(reportCopyId)}, ${sql(reportWorkId)}, 'QA-BIB-001', 'emprestado', 'Acervo de teste local');`);
statements.push(`insert into public.biblioteca_associacoes (pessoa_id, status, inicio_em) values (${sql(reportMemberPersonId)}, 'ativo', current_date - 30);`);
statements.push(`insert into public.emprestimos (id, exemplar_id, pessoa_id, prazo_devolucao, status, observacao) values (${sql(reportLoanId)}, ${sql(reportCopyId)}, ${sql(reportMemberPersonId)}, current_date + 7, 'em_aberto', 'Fixture sintética para relatórios locais.');`);

const readerHistoryBookId = fixtureUuid('fixture-reader-history-book');
const readerHistoryWorkId = fixtureUuid('fixture-reader-history-work');
const readerHistoryCopyId = fixtureUuid('fixture-reader-history-copy');
const readerHistoryLoanId = fixtureUuid('fixture-reader-history-loan');
statements.push(`insert into public.catalogo_livros (id, titulo, autor, editora, categoria, ativo) values (${sql(readerHistoryBookId)}, 'Empréstimo devolvido de exemplo', 'Equipe QA GEEF', 'GEEF QA', 'QA', true);`);
statements.push(`insert into public.obras (id, livro_id, titulo, autor, editora, categoria, ativo) values (${sql(readerHistoryWorkId)}, ${sql(readerHistoryBookId)}, 'Empréstimo devolvido de exemplo', 'Equipe QA GEEF', 'GEEF QA', 'QA', true);`);
statements.push(`insert into public.exemplares (id, obra_id, codigo, situacao, localizacao) values (${sql(readerHistoryCopyId)}, ${sql(readerHistoryWorkId)}, 'QA-LEITOR-HIST-001', 'disponivel', 'Acervo de teste local');`);
statements.push(`insert into public.emprestimos (id, exemplar_id, pessoa_id, data_retirada, prazo_devolucao, data_devolucao, status, observacao) values (${sql(readerHistoryLoanId)}, ${sql(readerHistoryCopyId)}, ${sql(qaReaderPersonId)}, current_date - 30, current_date - 16, current_date - 15, 'devolvido', 'Fixture sintética para histórico do leitor.');`);
const otherHistoryBookId = fixtureUuid('fixture-other-reader-history-book');
const otherHistoryWorkId = fixtureUuid('fixture-other-reader-history-work');
const otherHistoryCopyId = fixtureUuid('fixture-other-reader-history-copy');
const otherHistoryLoanId = fixtureUuid('fixture-other-reader-history-loan');
statements.push(`insert into public.catalogo_livros (id, titulo, autor, editora, categoria, ativo) values (${sql(otherHistoryBookId)}, 'Histórico de outra pessoa QA', 'Equipe QA GEEF', 'GEEF QA', 'QA', true);`);
statements.push(`insert into public.obras (id, livro_id, titulo, autor, editora, categoria, ativo) values (${sql(otherHistoryWorkId)}, ${sql(otherHistoryBookId)}, 'Histórico de outra pessoa QA', 'Equipe QA GEEF', 'GEEF QA', 'QA', true);`);
statements.push(`insert into public.exemplares (id, obra_id, codigo, situacao, localizacao) values (${sql(otherHistoryCopyId)}, ${sql(otherHistoryWorkId)}, 'QA-OUTRO-HIST-001', 'disponivel', 'Acervo de teste local');`);
statements.push(`insert into public.emprestimos (id, exemplar_id, pessoa_id, data_retirada, prazo_devolucao, data_devolucao, status, observacao) values (${sql(otherHistoryLoanId)}, ${sql(otherHistoryCopyId)}, ${sql(reportMemberPersonId)}, current_date - 30, current_date - 16, current_date - 15, 'devolvido', 'Fixture sintética de outra pessoa.');`);

statements.push("insert into public.rbac_permissions (permission_key, nome, modulo) values ('pode_biblioteca_consultar', 'Consultar Biblioteca', 'biblioteca'), ('pode_biblioteca_operar', 'Operar Biblioteca', 'biblioteca'), ('pode_aprovar_aquisicoes_biblioteca', 'Aprovar aquisições da Biblioteca', 'biblioteca') on conflict (permission_key) do nothing;");
statements.push('select public.rbac_reconcile_legacy_profiles();');
statements.push("select setval(pg_get_serial_sequence('public.ops_events', 'id'), coalesce(max(id), 0) + 1, false) from public.ops_events;");
statements.push('commit;');
await writeFile(path.join(root, 'snapshot', 'import.sql'), `${statements.join('\n')}\n`, 'utf8');

const accountLines = [...accounts.values()]
  .map((account) => `- ${account.email}: perfil ${account.role}`)
  .join('\n');
await writeFile(
  path.join(root, 'QA_ACCOUNTS.md'),
  `# Contas QA locais GEEF\n\nEstas contas existem somente no Supabase local \`geef-biblioteca-local\`.\n\nSenha compartilhada: \`${password}\`\n\n${accountLines}\n`,
  'utf8',
);
console.log(`Snapshot preparado: ${tableOrder.length} tabelas, ${[...data.values()].reduce((sum, rows) => sum + rows.length, 0)} registros, ${accounts.size} contas locais.`);
