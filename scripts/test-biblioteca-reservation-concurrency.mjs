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
const ids = { person: randomUUID(), allowlist: randomUUID(), book: randomUUID(), workA: randomUUID(), workB: randomUUID(), type: randomUUID() };
const tag = randomUUID().slice(0, 12);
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
  await admin.query('insert into public.pessoas_allowlist (id,nome,email,ativo) values ($1,$2,$3,true)', [ids.allowlist, 'Pessoa QA reservas concorrentes', `${tag}@qa.geef.local`]);
  await admin.query('insert into public.pessoas (id,nome,email,status,allowlist_id) values ($1,$2,$3,$4,$5)', [ids.person, 'Pessoa QA reservas concorrentes', `${tag}@qa.geef.local`, 'ativo', ids.allowlist]);
  await admin.query('insert into public.biblioteca_tipos_associacao (id,nome) values ($1,$2)', [ids.type, `Tipo QA reservas ${tag}`]);
  await admin.query('insert into public.biblioteca_associacoes (pessoa_id,tipo_associacao_id,status,inicio_em) values ($1,$2,$3,current_date)', [ids.person, ids.type, 'ativo']);
  await admin.query('insert into public.catalogo_livros (id,titulo,categoria,ativo) values ($1,$2,$3,true)', [ids.book, `Catálogo QA reservas ${tag}`, 'QA']);
  await admin.query('insert into public.obras (id,livro_id,titulo,ativo) values ($1,$2,$3,true),($4,$2,$5,true)', [ids.workA, ids.book, `Obra QA reservas A ${tag}`, ids.workB, `Obra QA reservas B ${tag}`]);
  await admin.query('commit');

  await beginAsLibrary(first);
  await first.query('select public.biblioteca_definir_politica_reserva_associacao($1,true,1)', [ids.type]);
  await first.query('select public.library_create_reservation($1,$2)', [ids.person, ids.workA]);
  await beginAsLibrary(second);
  let settled = false;
  let secondResult;
  const pending = second.query('select public.library_create_reservation($1,$2)', [ids.person, ids.workB]).then(
    (value) => { settled = true; secondResult = { value }; },
    (error) => { settled = true; secondResult = { error }; },
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (settled) throw new Error('A segunda reserva concorrente não esperou o lock da pessoa.');
  await first.query('commit');
  await pending;
  if (secondResult?.error?.code !== '23514') throw new Error('Chamadas paralelas ultrapassaram o limite de reservas ativas.');
  await second.query('rollback');

  const { rows } = await admin.query("select count(*)::integer as active from public.reservas where pessoa_id=$1 and status in ('aguardando','confirmado')", [ids.person]);
  if (rows[0]?.active !== 1) throw new Error('A contagem final da pessoa não corresponde ao limite de uma reserva.');
  console.log('Concorrência de reservas aprovada: duas sessões na mesma pessoa e em obras diferentes respeitaram limite 1.');
} finally {
  try { await first.query('rollback'); } catch {}
  try { await second.query('rollback'); } catch {}
  try {
    await admin.query('begin');
    await admin.query('delete from public.reservas where pessoa_id=$1', [ids.person]);
    await admin.query('delete from public.biblioteca_politica_reserva_eventos where tipo_associacao_id=$1', [ids.type]);
    await admin.query('delete from public.biblioteca_associacao_eventos where associacao_id in (select id from public.biblioteca_associacoes where pessoa_id=$1)', [ids.person]);
    await admin.query('alter table public.biblioteca_associacoes disable trigger biblioteca_associacoes_impedir_exclusao');
    try {
      await admin.query('delete from public.biblioteca_associacoes where pessoa_id=$1', [ids.person]);
    } finally {
      await admin.query('alter table public.biblioteca_associacoes enable trigger biblioteca_associacoes_impedir_exclusao');
    }
    await admin.query('delete from public.obras where id=any($1::uuid[])', [[ids.workA, ids.workB]]);
    await admin.query('delete from public.catalogo_livros where id=$1', [ids.book]);
    await admin.query('delete from public.biblioteca_tipos_associacao where id=$1', [ids.type]);
    await admin.query('delete from public.pessoas where id=$1', [ids.person]);
    await admin.query('delete from public.pessoas_allowlist where id=$1', [ids.allowlist]);
    await admin.query('commit');
  } catch (error) {
    try { await admin.query('rollback'); } catch {}
    throw error;
  } finally {
    await Promise.all([admin.end(), first.end(), second.end()]);
  }
}
