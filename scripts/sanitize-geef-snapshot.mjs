import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const directory = path.resolve('.local-geef/snapshot/public');
const tableNames = [
  'centros_custo', 'cursos_estudo', 'departamentos', 'funcoes', 'instituicao',
  'instituicao_contato_tipos', 'instituicao_contatos', 'lgpd_registros',
  'lgpd_solicitacoes', 'musica_creditos', 'musica_partes', 'musica_passes',
  'musica_sessoes', 'musicas', 'ops_events', 'pessoas', 'pessoas_allowlist',
  'plano_contas', 'profiles', 'temas_doutrinarios', 'usuarios_sistema',
];

const snapshots = new Map();
for (const table of tableNames) {
  snapshots.set(table, JSON.parse(await readFile(path.join(directory, `${table}.json`), 'utf8')));
}

const authIds = new Set();
for (const table of ['profiles', 'usuarios_sistema']) {
  for (const row of snapshots.get(table)) if (row.id) authIds.add(row.id);
}
for (const table of ['lgpd_registros', 'lgpd_solicitacoes']) {
  for (const row of snapshots.get(table)) if (row.user_id) authIds.add(row.user_id);
}

const activeAllowlistIds = snapshots.get('pessoas_allowlist')
  .filter((row) => row.ativo)
  .map((row) => row.id);
if (activeAllowlistIds.length === 0) throw new Error('Snapshot sem allowlist QA ativa.');
snapshots.get('pessoas').forEach((row, index) => {
  row.allowlist_id = activeAllowlistIds[index % activeAllowlistIds.length];
});

const authMap = new Map([...authIds].map((sourceId) => {
  const bytes = createHash('sha256').update(`geef-local-qa:${sourceId}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const value = bytes.toString('hex');
  const id = `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
  return [sourceId, id];
}));

function remapAuthReferences(value) {
  if (typeof value === 'string' && authMap.has(value)) return authMap.get(value);
  if (Array.isArray(value)) return value.map(remapAuthReferences);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = remapAuthReferences(value[key]);
  }
  return value;
}

const removedSensitiveKeys = [
  'cpf', 'rg', 'telefone', 'whatsapp', 'logradouro', 'numero', 'bairro',
  'cidade', 'estado', 'cep', 'observacoes', 'contato_emergencia',
];

for (const [table, rows] of snapshots) {
  for (const row of rows) {
    remapAuthReferences(row);
    if (table === 'pessoas') {
      for (const key of removedSensitiveKeys) delete row[key];
      delete row.data_nascimento;
      row.nome = `Pessoa QA ${String(row.id).slice(0, 8)}`;
      row.nome_social = null;
      row.email = `pessoa-${String(row.id).slice(0, 8)}@geef.local`;
    } else if (table === 'pessoas_allowlist') {
      row.nome = `Conta QA ${String(row.id).slice(0, 8)}`;
      row.email = `allowlist-${String(row.id).slice(0, 8)}@geef.local`;
      if ('telefone' in row) row.telefone = null;
    } else if (table === 'profiles') {
      row.nome_completo = `Conta QA ${String(row.id).slice(0, 8)}`;
      row.email = `snapshot-${String(row.id).slice(0, 8)}@geef.local`;
      row.avatar_url = null;
    } else if (table === 'lgpd_registros') {
      row.ip = null;
      row.referer = null;
      row.user_agent = null;
    } else if (table === 'lgpd_solicitacoes') {
      row.titular_nome = 'Titular QA';
      row.titular_email = `titular-${String(row.id).slice(0, 8)}@geef.local`;
      row.details = 'Registro anonimizado para QA.';
      row.resposta = row.resposta ? 'Resposta de QA anonimizada.' : null;
    } else if (table === 'instituicao_contatos') {
      for (const key of ['email', 'telefone', 'whatsapp', 'instagram', 'facebook', 'youtube']) {
        if (key in row) row[key] = null;
      }
    } else if (table === 'musica_passes') {
      row.audio_url = `http://127.0.0.1:54321/storage/v1/object/public/qa/${row.id}.mp3`;
    } else if (table === 'ops_events') {
      row.message = 'Evento operacional anonimizado para QA.';
      row.payload = {};
    }
  }
  await writeFile(path.join(directory, `${table}.json`), `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
}

const manifest = {
  source_project_ref: 'nycgpokqlmrfzegjlrwa',
  scope: 'public application tables with non-zero remote estimates',
  sanitized: true,
  auth_ids_remapped: authMap.size,
  generated_at: new Date().toISOString(),
  tables: Object.fromEntries([...snapshots].map(([table, rows]) => [table, rows.length])),
};
await writeFile(path.resolve('.local-geef/snapshot/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
process.stdout.write(`Sanitizado ${tableNames.length} tabelas; ${authMap.size} identidades Auth remapeadas.\n`);
