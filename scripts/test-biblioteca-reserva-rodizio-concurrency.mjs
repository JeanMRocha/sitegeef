import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';

const supabaseCli = process.platform === 'win32' ? path.resolve('node_modules/supabase/bin/supabase.exe') : 'npx';
const supabaseArgs = process.platform === 'win32' ? ['status', '--workdir', '.local-geef', '-o', 'env'] : ['supabase', 'status', '--workdir', '.local-geef', '-o', 'env'];
const status = spawnSync(supabaseCli, supabaseArgs, { encoding: 'utf8', windowsHide: true });
if (status.error || status.status !== 0) throw new Error('Supabase local indisponível; concorrência QA exige o Docker local ativo.');
const env = Object.fromEntries(status.stdout.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^"|"$/g, '')]] : [];
}));
const connectionString = env.DB_URL;
if (!connectionString) throw new Error('DB_URL local não foi fornecida pelo Supabase CLI.');
const databaseUrl = new URL(connectionString);
if (!['127.0.0.1', 'localhost', '::1'].includes(databaseUrl.hostname)) throw new Error('QA interrompido: banco não local.');

const { Client } = pg;
const admin = new Client({ connectionString, ssl: false });
const first = new Client({ connectionString, ssl: false });
const second = new Client({ connectionString, ssl: false });
const ids = { book: randomUUID(), work: randomUUID(), reservation1: randomUUID(), reservation2: randomUUID() };
const tag = randomUUID().replaceAll('-', '').slice(0, 10);
const codeA = `RR-${tag}-A`;
const codeB = `RR-${tag}-B`;
let claim = '';

async function beginAsLibrary(client) {
  await client.query('begin');
  await client.query('set local role authenticated');
  await client.query("select set_config('request.jwt.claims', $1, true)", [claim]);
}

try {
  await Promise.all([admin.connect(), first.connect(), second.connect()]);
  const { rows: users } = await admin.query("select id from auth.users where email = 'fixture-biblioteca@geef.local'");
  if (!users[0]) throw new Error('Fixture fixture-biblioteca não foi importado no Supabase local.');
  claim = JSON.stringify({ sub: users[0].id, app_metadata: { pode_biblioteca: true } });

  await admin.query('begin');
  await admin.query('insert into public.catalogo_livros (id,titulo,categoria,ativo) values ($1,$2,$3,true)', [ids.book, `Livro QA rodízio ${tag}`, 'QA']);
  await admin.query('insert into public.obras (id,livro_id,titulo,ativo) values ($1,$2,$3,true)', [ids.work, ids.book, `Obra QA rodízio ${tag}`]);
  await admin.query('insert into public.exemplares (obra_id,codigo,situacao) values ($1,$2,$3),($1,$4,$3)', [ids.work, codeA, 'disponivel', codeB]);
  await admin.query('insert into public.reservas (id,obra_id,posicao_fila,status) values ($1,$2,1,$3),($4,$2,2,$3)', [ids.reservation1, ids.work, 'aguardando', ids.reservation2]);
  await admin.query('commit');

  await beginAsLibrary(first);
  await first.query('select public.library_confirm_reservation($1,null)', [ids.reservation1]);
  await beginAsLibrary(second);
  let settled = false;
  let secondResult;
  const pending = second.query('select public.library_confirm_reservation($1,null)', [ids.reservation2]).then(
    (value) => { settled = true; secondResult = { value }; },
    (error) => { settled = true; secondResult = { error }; },
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (settled) throw new Error('A segunda confirmação não aguardou o lock da obra.');
  await first.query('commit');
  await pending;
  if (secondResult?.error) throw secondResult.error;
  await second.query('commit');

  const { rows } = await admin.query(
    'select reserva.id, exemplar.codigo from public.reservas reserva join public.exemplares exemplar on exemplar.id=reserva.exemplar_id where reserva.id=any($1::uuid[]) order by reserva.posicao_fila',
    [[ids.reservation1, ids.reservation2]],
  );
  if (rows.length !== 2 || rows[0].codigo !== codeA || rows[1].codigo !== codeB) {
    throw new Error(`Confirmações paralelas não avançaram o rodízio em FIFO: ${JSON.stringify(rows)}`);
  }
  console.log('Concorrência de reserva aprovada: duas sessões bloquearam por obra, preservaram FIFO e receberam exemplares distintos em rodízio.');
} finally {
  try { await first.query('rollback'); } catch {}
  try { await second.query('rollback'); } catch {}
  try {
    await admin.query('begin');
    await admin.query('delete from public.reservas where id=any($1::uuid[])', [[ids.reservation1, ids.reservation2]]);
    await admin.query('delete from public.biblioteca_reserva_rodizio where obra_id=$1', [ids.work]);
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
