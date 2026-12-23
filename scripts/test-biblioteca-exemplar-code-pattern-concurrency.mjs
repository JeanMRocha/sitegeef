import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';

const cli = process.platform === 'win32' ? path.resolve('node_modules/supabase/bin/supabase.exe') : 'npx';
const args = process.platform === 'win32' ? ['status', '--workdir', '.local-geef', '-o', 'env'] : ['supabase', 'status', '--workdir', '.local-geef', '-o', 'env'];
const status = spawnSync(cli, args, { encoding: 'utf8', windowsHide: true });
if (status.error || status.status !== 0) throw new Error('Supabase local indisponível; concorrência QA exige o Docker local ativo.');
const env = Object.fromEntries(status.stdout.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^"|"$/g, '')]] : [];
}));
const connectionString = env.DB_URL;
if (!connectionString || !['127.0.0.1', 'localhost', '::1'].includes(new URL(connectionString).hostname)) {
  throw new Error('Concorrência interrompida: DB_URL não aponta para o Supabase local.');
}

const { Client } = pg;
const admin = new Client({ connectionString, ssl: false });
const first = new Client({ connectionString, ssl: false });
const second = new Client({ connectionString, ssl: false });
const ids = { book: randomUUID(), work: randomUUID(), pattern: randomUUID() };
const prefix = `QA-CONC-${randomUUID().slice(0, 8).toUpperCase()}-`;
let claim = '';

async function beginAsLibrary(client) {
  await client.query('begin');
  await client.query('set local role authenticated');
  await client.query("select set_config('request.jwt.claims', $1, true)", [claim]);
}

try {
  await Promise.all([admin.connect(), first.connect(), second.connect()]);
  const { rows: users } = await admin.query("select id from auth.users where email = 'fixture-biblioteca@geef.local'");
  if (!users[0]) throw new Error('Fixture fixture-biblioteca não foi importada no Supabase local.');
  claim = JSON.stringify({ sub: users[0].id, app_metadata: { pode_biblioteca: true } });
  await admin.query('begin');
  await admin.query('insert into public.catalogo_livros (id,titulo,categoria,ativo) values ($1,$2,$3,true)', [ids.book, `QA concorrência ${prefix}`, 'QA']);
  await admin.query('insert into public.obras (id,livro_id,titulo,ativo) values ($1,$2,$3,true)', [ids.work, ids.book, `QA concorrência ${prefix}`]);
  await admin.query('insert into public.biblioteca_padroes_codigo_exemplar (id,nome,prefixo,largura_numero) values ($1,$2,$3,4)', [ids.pattern, `QA concorrência ${prefix}`, prefix]);
  await admin.query('commit');

  await beginAsLibrary(first);
  const generatedFirst = await first.query('select codigo from public.biblioteca_gerar_exemplares_por_padrao($1,$2,3)', [ids.work, ids.pattern]);
  await beginAsLibrary(second);
  let settled = false;
  let secondResult;
  const pending = second.query('select codigo from public.biblioteca_gerar_exemplares_por_padrao($1,$2,3)', [ids.work, ids.pattern]).then(
    (result) => { settled = true; secondResult = { result }; },
    (error) => { settled = true; secondResult = { error }; },
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (settled) throw new Error('A segunda geração não aguardou o lock da sequência compartilhada.');
  await first.query('commit');
  await pending;
  if (secondResult?.error) throw secondResult.error;
  await second.query('commit');

  const codes = [...generatedFirst.rows, ...secondResult.result.rows].map((row) => row.codigo);
  const { rows: patternRows } = await admin.query('select proximo_numero from public.biblioteca_padroes_codigo_exemplar where id=$1', [ids.pattern]);
  if (codes.length !== 6 || new Set(codes).size !== 6 || patternRows[0]?.proximo_numero !== '7') {
    throw new Error(`Gerações concorrentes criaram sequência inconsistente (${codes.join(',')}; próximo=${patternRows[0]?.proximo_numero}).`);
  }
  console.log(`Concorrência de códigos aprovada: duas sessões criaram ${codes.length} códigos únicos e avançaram a sequência até 7.`);
} finally {
  try { await first.query('rollback'); } catch {}
  try { await second.query('rollback'); } catch {}
  try {
    await admin.query('begin');
    await admin.query('delete from public.exemplares where obra_id=$1', [ids.work]);
    await admin.query('delete from public.biblioteca_padroes_codigo_exemplar where id=$1', [ids.pattern]);
    await admin.query('delete from public.obras where id=$1', [ids.work]);
    await admin.query('delete from public.catalogo_livros where id=$1', [ids.book]);
    await admin.query('commit');
  } catch (error) {
    try { await admin.query('rollback'); } catch {}
    throw error;
  } finally {
    await Promise.all([admin.end(), first.end(), second.end()]);
  }
}
