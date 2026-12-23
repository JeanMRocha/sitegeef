import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import pg from "pg";

const supabaseCli = process.platform === "win32"
  ? path.resolve("node_modules/supabase/bin/supabase.exe")
  : "npx";
const supabaseArgs = process.platform === "win32"
  ? ["status", "--workdir", ".local-geef", "-o", "env"]
  : ["supabase", "status", "--workdir", ".local-geef", "-o", "env"];
const status = spawnSync(supabaseCli, supabaseArgs, {
  encoding: "utf8",
  windowsHide: true,
});
if (status.error || status.status !== 0) throw new Error("Supabase local indisponível; concorrência QA exige o Docker local ativo.");
const env = Object.fromEntries(status.stdout.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^"|"$/g, "")]] : [];
}));
const connectionString = env.DB_URL;
if (!connectionString) throw new Error("DB_URL local não foi fornecida pelo Supabase CLI.");
const databaseUrl = new URL(connectionString);
if (!(["127.0.0.1", "localhost", "::1"].includes(databaseUrl.hostname))) {
  throw new Error("QA interrompido: a conexão do banco não aponta para localhost.");
}

const { Client } = pg;
const admin = new Client({ connectionString, ssl: false });
const first = new Client({ connectionString, ssl: false });
const second = new Client({ connectionString, ssl: false });
const ids = {
  book: randomUUID(), work: randomUUID(), person: randomUUID(), personTwo: randomUUID(), allowlist: randomUUID(), allowlistTwo: randomUUID(),
  copies: [randomUUID(), randomUUID(), randomUUID()],
  codes: [randomUUID(), randomUUID(), randomUUID()].map((value) => `QA-CONC-${value.slice(0, 12)}`),
  visitKey: randomUUID(),
};
let claim = "";
let previousConfig = null;

async function beginAsLibrary(client) {
  await client.query("begin");
  await client.query("set local role authenticated");
  await client.query("select set_config('request.jwt.claims', $1, true)", [claim]);
}

async function assertBlockedUntilCommit(client, query, label) {
  let settled = false;
  let result;
  const pending = client.query(query).then(
    (value) => { settled = true; result = { value }; },
    (error) => { settled = true; result = { error }; },
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (settled) throw new Error(`${label}: a chamada concorrente terminou antes da liberação do lock.`);
  return { pending, readResult: () => result };
}

try {
  await Promise.all([admin.connect(), first.connect(), second.connect()]);
  const { rows: actorRows } = await admin.query("select id from auth.users where email = 'fixture-biblioteca@geef.local'");
  if (!actorRows[0]) throw new Error("Fixture fixture-biblioteca não foi importado no Supabase local.");
  claim = JSON.stringify({ sub: actorRows[0].id, app_metadata: { pode_biblioteca: true } });
  const { rows: configRows } = await admin.query(
    "select exige_associacao_ativa, limite_emprestimos_pessoa from public.biblioteca_configuracoes where id is true",
  );
  previousConfig = configRows[0] ?? null;
  const { rows: authorityRows } = await admin.query(
    "select id from public.catalogo_tipos_materiais where ativo order by id limit 1",
  );
  if (!authorityRows[0]) throw new Error("É necessário um tipo de material ativo no fixture local.");
  await admin.query("begin");
  await admin.query("insert into public.pessoas_allowlist (id, nome, email, ativo) values ($1, $2, $3, true)", [ids.allowlist, "Pessoa QA Concorrência", `${ids.person}@qa.geef.local`]);
  await admin.query("insert into public.pessoas (id, nome, email, status, allowlist_id) values ($1, $2, $3, 'ativo', $4)", [ids.person, "Pessoa QA Concorrência", `${ids.person}@qa.geef.local`, ids.allowlist]);
  await admin.query("insert into public.pessoas_allowlist (id, nome, email, ativo) values ($1, $2, $3, true)", [ids.allowlistTwo, "Pessoa QA Fila", `${ids.personTwo}@qa.geef.local`]);
  await admin.query("insert into public.pessoas (id, nome, email, status, allowlist_id) values ($1, $2, $3, 'ativo', $4)", [ids.personTwo, "Pessoa QA Fila", `${ids.personTwo}@qa.geef.local`, ids.allowlistTwo]);
  await admin.query("insert into public.catalogo_livros (id, titulo, categoria, ativo) values ($1, $2, 'QA', true)", [ids.book, `Obra QA concorrência ${ids.book}`]);
  await admin.query("insert into public.obras (id, livro_id, titulo, ativo) values ($1, $2, $3, true)", [ids.work, ids.book, `Obra QA concorrência ${ids.book}`]);
  for (let index = 0; index < ids.copies.length; index += 1) {
    await admin.query("insert into public.exemplares (id, obra_id, codigo, situacao) values ($1, $2, $3, 'disponivel')", [ids.copies[index], ids.work, ids.codes[index]]);
  }
  await admin.query("update public.biblioteca_configuracoes set exige_associacao_ativa = false, limite_emprestimos_pessoa = 0 where id is true");
  await admin.query("commit");

  await beginAsLibrary(first);
  await first.query("select public.library_create_loan($1, $2, current_date + 7, current_date)", [ids.copies[0], ids.person]);
  await beginAsLibrary(second);
  const sameCopy = await assertBlockedUntilCommit(
    second,
    { text: "select public.library_create_loan($1, $2, current_date + 7, current_date)", values: [ids.copies[0], ids.person] },
    "Exemplar único",
  );
  await first.query("commit");
  await sameCopy.pending;
  if (sameCopy.readResult()?.error?.code !== "23514") throw new Error("Exemplar único: duas sessões não foram serializadas em uma única retirada.");
  await second.query("rollback");

  await beginAsLibrary(first);
  await first.query("select public.library_return_loan((select id from public.emprestimos where exemplar_id = $1 and status = 'em_aberto'))", [ids.copies[0]]);
  await first.query("commit");
  await admin.query("update public.biblioteca_configuracoes set limite_emprestimos_pessoa = 1 where id is true");
  await beginAsLibrary(first);
  await first.query("select public.library_create_loan($1, $2, current_date + 7, current_date)", [ids.copies[1], ids.person]);
  await beginAsLibrary(second);
  const samePerson = await assertBlockedUntilCommit(
    second,
    { text: "select public.library_create_loan($1, $2, current_date + 7, current_date)", values: [ids.copies[2], ids.person] },
    "Limite por pessoa",
  );
  await first.query("commit");
  await samePerson.pending;
  if (samePerson.readResult()?.error?.code !== "23514") throw new Error("Limite por pessoa: sessões concorrentes excederam a cota configurada.");
  await second.query("rollback");

  await admin.query("update public.biblioteca_configuracoes set limite_emprestimos_pessoa = 0 where id is true");
  await beginAsLibrary(first);
  const firstQueue = await first.query("select (public.library_create_reservation($1, $2)).posicao_fila as position", [ids.person, ids.work]);
  await beginAsLibrary(second);
  const secondQueue = await assertBlockedUntilCommit(
    second,
    { text: "select (public.library_create_reservation($1, $2)).posicao_fila as position", values: [ids.personTwo, ids.work] },
    "Fila de reservas",
  );
  await first.query("commit");
  await secondQueue.pending;
  if (secondQueue.readResult()?.error || firstQueue.rows[0]?.position !== 1 || secondQueue.readResult()?.value?.rows[0]?.position !== 2) {
    throw new Error("Fila de reservas: posições concorrentes não ficaram sequenciais.");
  }
  await second.query("commit");

  await beginAsLibrary(first);
  const loan = await first.query("select (public.library_create_loan($1, $2, current_date + 7, current_date)).id as id", [ids.copies[0], ids.person]);
  await first.query("commit");
  await beginAsLibrary(first);
  await first.query("select public.library_return_loan($1)", [loan.rows[0].id]);
  await beginAsLibrary(second);
  const doubleReturn = await assertBlockedUntilCommit(
    second,
    { text: "select public.library_return_loan($1)", values: [loan.rows[0].id] },
    "Devolução duplicada",
  );
  await first.query("commit");
  await doubleReturn.pending;
  if (doubleReturn.readResult()?.error?.code !== "23514") throw new Error("Devolução duplicada: duas sessões finalizaram o mesmo empréstimo.");
  await second.query("rollback");
  const dispatch = await admin.query(
    "select exemplar.situacao, first_reservation.status as first_status, first_reservation.exemplar_id as first_copy, second_reservation.status as second_status from public.exemplares exemplar join public.reservas first_reservation on first_reservation.pessoa_id = $1 and first_reservation.obra_id = $2 and first_reservation.posicao_fila = 1 join public.reservas second_reservation on second_reservation.pessoa_id = $3 and second_reservation.obra_id = $2 and second_reservation.posicao_fila = 2 where exemplar.id = $4",
    [ids.person, ids.work, ids.personTwo, ids.copies[0]],
  );
  const state = dispatch.rows[0];
  if (state?.situacao !== "reservado" || state.first_status !== "confirmado" || state.first_copy !== ids.copies[0] || state.second_status !== "aguardando") {
    throw new Error("Devoluções concorrentes não mantiveram o despacho FIFO da fila.");
  }

  const visitDate = new Date().toISOString().slice(0, 10);
  await beginAsLibrary(first);
  const firstVisit = await first.query(
    "select public.biblioteca_registrar_visitas($1::date, 'visitante', 1, null, $2::uuid) as id",
    [visitDate, ids.visitKey],
  );
  await beginAsLibrary(second);
  const duplicateVisit = await assertBlockedUntilCommit(
    second,
    { text: "select public.biblioteca_registrar_visitas($1::date, 'visitante', 1, null, $2::uuid) as id", values: [visitDate, ids.visitKey] },
    "Submissão repetida do contador",
  );
  await first.query("commit");
  await duplicateVisit.pending;
  const duplicateResult = duplicateVisit.readResult();
  if (duplicateResult?.error || duplicateResult?.value?.rows[0]?.id !== firstVisit.rows[0]?.id) {
    throw new Error("Contador de visitas: requisições concorrentes com a mesma chave não retornaram o evento original.");
  }
  await second.query("commit");
  const visitCount = await admin.query(
    "select count(*)::int as count from public.biblioteca_visitas where chave_idempotencia = $1::uuid",
    [ids.visitKey],
  );
  if (visitCount.rows[0]?.count !== 1) throw new Error("Contador de visitas: a chave repetida criou mais de um evento.");

  console.log("Concorrência local aprovada: exemplar único, limite por pessoa, posições FIFO, devolução e contagem de visitas idempotentes preservados em sessões PostgreSQL paralelas.");
} finally {
  for (const client of [first, second]) {
    try { await client.query("rollback"); } catch {}
  }
  try {
    try { await admin.query("rollback"); } catch {}
    await admin.query("begin");
    await admin.query("delete from public.biblioteca_visitas where chave_idempotencia = $1::uuid", [ids.visitKey]);
    await admin.query("delete from public.biblioteca_emprestimo_eventos where emprestimo_id in (select id from public.emprestimos where exemplar_id = any($1::uuid[]))", [ids.copies]);
    await admin.query("delete from public.biblioteca_multas where emprestimo_id in (select id from public.emprestimos where exemplar_id = any($1::uuid[]))", [ids.copies]);
    await admin.query("delete from public.emprestimos where exemplar_id = any($1::uuid[])", [ids.copies]);
    await admin.query("delete from public.reservas where obra_id = $1", [ids.work]);
    await admin.query("delete from public.exemplares where id = any($1::uuid[])", [ids.copies]);
    await admin.query("delete from public.obras where id = $1", [ids.work]);
    await admin.query("delete from public.catalogo_livros where id = $1", [ids.book]);
    await admin.query("delete from public.pessoas where id = any($1::uuid[])", [[ids.person, ids.personTwo]]);
    await admin.query("delete from public.pessoas_allowlist where id = $1", [ids.allowlist]);
    await admin.query("delete from public.pessoas_allowlist where id = $1", [ids.allowlistTwo]);
    await admin.query("update public.biblioteca_configuracoes set exige_associacao_ativa = $1, limite_emprestimos_pessoa = $2 where id is true", [previousConfig?.exige_associacao_ativa ?? false, previousConfig?.limite_emprestimos_pessoa ?? 0]);
    await admin.query("commit");
  } catch (error) {
    try { await admin.query("rollback"); } catch {}
    throw error;
  } finally {
    await Promise.all([admin.end(), first.end(), second.end()]);
  }
}
