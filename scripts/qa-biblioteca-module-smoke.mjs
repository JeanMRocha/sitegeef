import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";

const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const baseUrl = `http://127.0.0.1:${port}`;
const credentials = await readFile(".local-geef/QA_ACCOUNTS.md", "utf8");
const email = credentials.match(/^- (fixture-biblioteca@geef\.local):/m)?.[1];
const financeEmail = credentials.match(/^- (fixture-financeiro@geef\.local):/m)?.[1];
const readerEmail = credentials.match(/^- (fixture-leitura@geef\.local):/m)?.[1];
const unlinkedEmail = credentials.match(/^- (fixture-admin@geef\.local):/m)?.[1];
const password = credentials.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!email || !financeEmail || !readerEmail || !unlinkedEmail || !password) throw new Error("Fixtures locais da Biblioteca e Financeiro não foram encontradas.");

const routes = [
  "/admin/biblioteca",
  "/admin/biblioteca/nova-obra",
  "/admin/biblioteca/catalogo-remoto",
  "/admin/biblioteca/importar-catalogo",
  "/admin/biblioteca/importar-exemplares",
  "/admin/biblioteca/regras",
  "/admin/biblioteca/associados",
  "/admin/biblioteca/associados/importar",
  "/admin/biblioteca/associados/tipos",
  "/admin/biblioteca/emprestimos",
  "/admin/biblioteca/emprestimos/novo",
  "/admin/biblioteca/devolucao-rapida",
  "/admin/biblioteca/reservas",
  "/admin/biblioteca/reservas/nova",
  "/admin/biblioteca/multas",
  "/admin/biblioteca/aquisicoes",
  "/admin/biblioteca/interbibliotecas",
  "/admin/biblioteca/inventarios",
  "/admin/biblioteca/seriados",
  "/admin/biblioteca/relatorios",
  "/admin/biblioteca/visitas",
  "/admin/biblioteca/relatorios/salvos",
  "/admin/biblioteca/cadastros",
  "/admin/biblioteca/cadastros/padroes-codigo",
  "/admin/biblioteca/acervo-digital",
  "/admin/biblioteca/acervo-digital/integridade",
  "/admin/biblioteca/sistema",
];

async function mapInBatches(items, batchSize, operation) {
  const results = [];
  for (let offset = 0; offset < items.length; offset += batchSize) {
    const batch = items.slice(offset, offset + batchSize);
    results.push(...await Promise.all(batch.map(operation)));
  }
  return results;
}

async function collectProtectedBibliotecaPages(directory, segments = []) {
  const pageRoutes = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const segment = entry.name.startsWith("[")
        ? "00000000-0000-0000-0000-000000000001"
        : entry.name.startsWith("(") ? "" : entry.name;
      pageRoutes.push(...await collectProtectedBibliotecaPages(
        join(directory, entry.name),
        segment ? [...segments, segment] : segments,
      ));
    } else if (entry.name === "page.tsx") {
      pageRoutes.push(`/admin/biblioteca${segments.length ? `/${segments.join("/")}` : ""}`);
    }
  }
  return pageRoutes;
}

async function collectProtectedBibliotecaApis(directory, segments = []) {
  const apiHandlers = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const segment = entry.name.startsWith("[")
        ? "00000000-0000-0000-0000-000000000001"
        : entry.name.startsWith("(") ? "" : entry.name;
      apiHandlers.push(...await collectProtectedBibliotecaApis(
        join(directory, entry.name),
        segment ? [...segments, segment] : segments,
      ));
    } else if (entry.name === "route.ts") {
      const source = await readFile(join(directory, entry.name), "utf8");
      const methodPattern = /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\b|export\s+const\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s*=/g;
      for (const match of source.matchAll(methodPattern)) {
        const method = match[1] ?? match[2];
        const route = `/api/admin/biblioteca${segments.length ? `/${segments.join("/")}` : ""}`;
        apiHandlers.push([method, route]);
      }
    }
  }
  return apiHandlers;
}

function runLocalSql(sql, operation) {
  const result = spawnSync("docker", [
    "exec",
    "supabase_db_geef-biblioteca-local",
    "psql",
    "-U", "postgres",
    "-d", "postgres",
    "-v", "ON_ERROR_STOP=1",
    "-At",
    "-c", sql,
  ], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) {
    throw new Error(`${operation}: ${result.stderr || result.error?.message || "psql falhou"}`);
  }
  return result.stdout;
}

function removeCatalogImportFixture(fixture) {
  runLocalSql(`begin; delete from public.obras where titulo = '${fixture.title}'; delete from public.catalogo_livros where titulo = '${fixture.title}' and autor = 'Equipe QA'; commit;`, "Não foi possível remover a obra sintética da importação CSV");
}

function removeMarcImportFixture(fixture) {
  const title = fixture.title.replaceAll("'", "''");
  const author = fixture.author.replaceAll("'", "''");
  runLocalSql(`begin; delete from public.catalogo_livro_autores where livro_id in (select id from public.catalogo_livros where titulo = '${title}' and autor = '${author}'); delete from public.obras where titulo = '${title}' and autor = '${author}'; delete from public.catalogo_livros where titulo = '${title}' and autor = '${author}'; commit;`, "Não foi possível remover a obra sintética da importação MARC");
}

function createOpacPaginationFixture(runId) {
  const prefix = `QA OPAC navegação ${runId}`;
  runLocalSql(`begin;
insert into public.catalogo_livros (id, titulo, categoria, ativo)
select gen_random_uuid(), '${prefix} ' || lpad(numero::text, 2, '0'), 'QA OPAC', true
from generate_series(1, 27) numero;
insert into public.obras (id, livro_id, titulo, ativo)
select gen_random_uuid(), livro.id, livro.titulo, true
from public.catalogo_livros livro where livro.titulo like '${prefix} %';
insert into public.exemplares (obra_id, codigo, situacao)
select obra.id, 'QA-OPAC-' || obra.id::text, 'disponivel'
from public.obras obra
where obra.titulo like '${prefix} %'
order by obra.titulo
limit 3;
commit;`, "Não foi possível criar as obras sintéticas para paginação do OPAC");
  return { prefix };
}

function removeOpacPaginationFixture(fixture) {
  runLocalSql(`begin; delete from public.obras where titulo like '${fixture.prefix} %'; delete from public.catalogo_livros where titulo like '${fixture.prefix} %'; commit;`, "Não foi possível remover as obras sintéticas da paginação do OPAC");
  const remaining = runLocalSql(
    `select (select count(*) from public.obras where titulo like '${fixture.prefix} %') + (select count(*) from public.catalogo_livros where titulo like '${fixture.prefix} %')`,
    "Não foi possível confirmar a limpeza das obras sintéticas da paginação do OPAC",
  ).trim();
  if (remaining !== "0") throw new Error("A limpeza da fixture de paginação do OPAC deixou registros no banco local.");
}

function createOpacVisibilityFixture(runId) {
  const prefix = `QA OPAC exibição ${runId}`;
  const featuredId = randomUUID();
  const hiddenId = randomUUID();
  runLocalSql(`begin;
insert into public.catalogo_livros (id, titulo, autor, categoria, ativo, opac_visivel, destaque_opac)
values
  ('${randomUUID()}', '${prefix} destaque', 'Equipe QA', 'QA OPAC', true, true, true),
  ('${randomUUID()}', '${prefix} oculta', 'Equipe QA', 'QA OPAC', true, false, false);
insert into public.obras (id, livro_id, titulo, autor, categoria, ativo)
select '${featuredId}'::uuid, livro.id, livro.titulo, livro.autor, livro.categoria, true
from public.catalogo_livros livro where livro.titulo = '${prefix} destaque';
insert into public.obras (id, livro_id, titulo, autor, categoria, ativo)
select '${hiddenId}'::uuid, livro.id, livro.titulo, livro.autor, livro.categoria, true
from public.catalogo_livros livro where livro.titulo = '${prefix} oculta';
commit;`, "Não foi possível criar as obras sintéticas de visibilidade do OPAC");
  return { prefix, featuredId, hiddenId };
}

function removeOpacVisibilityFixture(fixture) {
  runLocalSql(`begin; delete from public.obras where id in ('${fixture.featuredId}'::uuid, '${fixture.hiddenId}'::uuid); delete from public.catalogo_livros where titulo like '${fixture.prefix} %'; commit;`, "Não foi possível remover as obras sintéticas de visibilidade do OPAC");
  const remaining = runLocalSql(
    `select (select count(*) from public.obras where id in ('${fixture.featuredId}'::uuid, '${fixture.hiddenId}'::uuid)) + (select count(*) from public.catalogo_livros where titulo like '${fixture.prefix} %')`,
    "Não foi possível confirmar a limpeza das obras sintéticas de visibilidade",
  ).trim();
  if (remaining !== "0") throw new Error("A limpeza da fixture de visibilidade do OPAC deixou registros no banco local.");
}

function createQuickReturnFixture(runId) {
  const ids = { bookId: randomUUID(), workId: randomUUID(), copyId: randomUUID(), loanId: randomUUID() };
  const barcode = `QA-DEVOLUCAO-${runId.slice(0, 12)}`;
  const personId = runLocalSql(
    "select u.pessoa_id::text from public.usuarios_sistema u join auth.users a on a.id = u.id where a.email = 'fixture-leitura@geef.local' and u.pessoa_id is not null limit 1",
    "Não foi possível localizar a pessoa vinculada à fixture de leitura",
  ).trim();
  if (!/^[0-9a-f-]{36}$/i.test(personId)) throw new Error("A fixture de leitura não tem pessoa vinculada.");
  runLocalSql(`begin;
insert into public.catalogo_livros (id, titulo, autor, editora, categoria, ativo) values ('${ids.bookId}', 'QA devolução rápida ${runId}', 'Equipe QA', 'GEEF QA', 'QA', true);
insert into public.obras (id, livro_id, titulo, autor, editora, categoria, ativo) values ('${ids.workId}', '${ids.bookId}', 'QA devolução rápida ${runId}', 'Equipe QA', 'GEEF QA', 'QA', true);
insert into public.exemplares (id, obra_id, codigo, situacao, localizacao) values ('${ids.copyId}', '${ids.workId}', '${barcode}', 'emprestado', 'Acervo QA');
insert into public.emprestimos (id, exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status, observacao) values ('${ids.loanId}', '${ids.copyId}', '${personId}', current_date, current_date + 30, 'em_aberto', 'Fixture temporária do smoke de devolução rápida');
commit;`, "Não foi possível preparar o empréstimo temporário para devolução rápida");
  return { ...ids, barcode };
}

function removeQuickReturnFixture(fixture) {
  runLocalSql(`begin; delete from public.biblioteca_emprestimo_eventos where emprestimo_id = '${fixture.loanId}'; delete from public.emprestimos where id = '${fixture.loanId}'; delete from public.exemplares where id = '${fixture.copyId}'; delete from public.obras where id = '${fixture.workId}'; delete from public.catalogo_livros where id = '${fixture.bookId}'; commit;`, "Não foi possível remover a fixture temporária de devolução rápida");
}

function createReservationCheckoutFixture(runId) {
  const ids = { bookId: randomUUID(), workId: randomUUID(), copyId: randomUUID() };
  const code = `QA-RESERVA-RETIRADA-${runId.slice(0, 10)}`;
  const personId = runLocalSql(
    "select u.pessoa_id::text from public.usuarios_sistema u join auth.users a on a.id = u.id where a.email = 'fixture-leitura@geef.local' and u.pessoa_id is not null limit 1",
    "Não foi possível localizar a pessoa da fixture de leitura para a retirada da reserva",
  ).trim();
  if (!/^[0-9a-f-]{36}$/i.test(personId)) throw new Error("A fixture de leitura não tem pessoa vinculada.");
  runLocalSql(`begin;
insert into public.catalogo_livros (id, titulo, autor, categoria, ativo) values ('${ids.bookId}', 'QA retirada de reserva ${runId}', 'Equipe QA', 'QA', true);
insert into public.obras (id, livro_id, titulo, autor, categoria, ativo) values ('${ids.workId}', '${ids.bookId}', 'QA retirada de reserva ${runId}', 'Equipe QA', 'QA', true);
insert into public.exemplares (id, obra_id, codigo, situacao, localizacao) values ('${ids.copyId}', '${ids.workId}', '${code}', 'disponivel', 'Acervo QA');
commit;`, "Não foi possível preparar a reserva confirmada temporária");
  return { ...ids, code, personId, title: `QA retirada de reserva ${runId}` };
}

function removeReservationCheckoutFixture(fixture) {
  runLocalSql(`begin; delete from public.biblioteca_emprestimo_eventos where emprestimo_id in (select id from public.emprestimos where exemplar_id = '${fixture.copyId}'); delete from public.emprestimos where exemplar_id = '${fixture.copyId}'; delete from public.reservas where obra_id = '${fixture.workId}'; delete from public.exemplares where id = '${fixture.copyId}'; delete from public.obras where id = '${fixture.workId}'; delete from public.catalogo_livros where id = '${fixture.bookId}'; commit;`, "Não foi possível remover a fixture temporária de retirada de reserva");
}

function createVisitorFixture(runId) {
  const output = runLocalSql(
    "select (current_date - 1)::text || '|' || (select id::text from auth.users where email = 'fixture-biblioteca@geef.local') || '|' || coalesce((select id::text from public.biblioteca_visitas where data_visita = current_date - 1 and tipo = 'visitante' order by registrado_em desc limit 1), '') || '|' || clock_timestamp()::text",
    "Não foi possível preparar a data e a conta de operação para QA do contador",
  ).trim();
  const [date, operatorId, previousId, startedAt] = output.split('|');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[0-9a-f-]{36}$/i.test(operatorId)) {
    throw new Error("A fixture de operação não retornou dados válidos para o contador de visitas.");
  }
  return { date, operatorId, previousId, startedAt, reason: `QA ajuste ${runId}`, ids: [] };
}

function captureVisitorEntry(fixture, quantity, reason = null) {
  const reasonCondition = reason ? `motivo_ajuste = '${reason}'` : `quantidade = ${quantity} and motivo_ajuste is null and id <> ${fixture.previousId ? `'${fixture.previousId}'::uuid` : "'00000000-0000-0000-0000-000000000000'::uuid"}`;
  const output = runLocalSql(
    `select id::text from public.biblioteca_visitas where registrado_por = '${fixture.operatorId}'::uuid and data_visita = '${fixture.date}'::date and tipo = 'visitante' and ${reasonCondition} order by registrado_em desc limit 1`,
    "Não foi possível localizar o lançamento sintético do contador",
  ).trim();
  const id = output.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (id && !fixture.ids.includes(id)) fixture.ids.push(id);
}

function removeVisitorFixture(fixture) {
  const ids = fixture.ids.map((id) => `'${id}'::uuid`).join(", ");
  const explicitIds = ids ? `id in (${ids}) or ` : "";
  const previousId = fixture.previousId ? `'${fixture.previousId}'::uuid` : "'00000000-0000-0000-0000-000000000000'::uuid";
  runLocalSql(
    `delete from public.biblioteca_visitas where ${explicitIds}(registrado_por = '${fixture.operatorId}'::uuid and data_visita = '${fixture.date}'::date and tipo = 'visitante' and registrado_em >= '${fixture.startedAt}'::timestamptz and (motivo_ajuste = '${fixture.reason}' or (quantidade = 1 and motivo_ajuste is null and id <> ${previousId})))`,
    "Não foi possível remover as visitas sintéticas do smoke",
  );
}

function createFinanceMappingFixture(runId) {
  const accountCode = `QA-${runId.slice(0, 12)}`;
  const accountName = `QA Livraria ${runId}`;
  const fineAccountName = `QA Multas Biblioteca ${runId}`;
  const expenseAccountName = `QA Aquisição Biblioteca ${runId}`;
  const centerName = `QA Centro financeiro ${runId}`;
  const previousOutput = runLocalSql(
    "select jsonb_build_object('livraria', (select jsonb_build_object('conta_receita_id', conta_receita_id, 'centro_custo_id', centro_custo_id) from public.livraria_financeiro_configuracoes where id is true), 'biblioteca', (select jsonb_build_object('conta_receita_id', conta_receita_id, 'centro_custo_id', centro_custo_id, 'conta_despesa_aquisicao_id', conta_despesa_aquisicao_id, 'centro_custo_aquisicao_id', centro_custo_aquisicao_id) from public.biblioteca_financeiro_configuracoes where id is true), 'livraria_movements', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'conta_id', conta_id, 'centro_custo_id', centro_custo_id)) from public.movimentos_financeiros where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria'), '[]'::jsonb), 'biblioteca_fines', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'conta_id', conta_id, 'centro_custo_id', centro_custo_id)) from public.movimentos_financeiros where origem_modulo = 'biblioteca' and origem_tipo = 'multa_biblioteca'), '[]'::jsonb), 'biblioteca_acquisitions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'conta_id', conta_id, 'centro_custo_id', centro_custo_id)) from public.movimentos_financeiros where origem_modulo = 'biblioteca' and origem_tipo = 'pagamento_aquisicao_biblioteca'), '[]'::jsonb))::text",
    "Não foi possível ler as configurações financeiras locais",
  ).trim();
  const previous = JSON.parse(previousOutput);
  const output = runLocalSql(`begin; insert into public.plano_contas (codigo, nome, tipo) values ('${accountCode}', '${accountName}', 'receita') returning id::text; insert into public.plano_contas (codigo, nome, tipo) values ('${accountCode}-M', '${fineAccountName}', 'receita') returning id::text; insert into public.plano_contas (codigo, nome, tipo) values ('${accountCode}-D', '${expenseAccountName}', 'despesa') returning id::text; insert into public.centros_custo (nome) values ('${centerName}') returning id::text; commit;`, "Não foi possível criar classificações sintéticas de QA");
  const ids = [...output.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)].map((match) => match[0]);
  if (ids.length !== 4) {
    runLocalSql(`delete from public.plano_contas where codigo in ('${accountCode}', '${accountCode}-M', '${accountCode}-D'); delete from public.centros_custo where nome = '${centerName}';`, "Não foi possível limpar as classificações sintéticas incompletas");
    throw new Error("A classificação sintética não retornou os identificadores esperados.");
  }
  return { accountId: ids[0], fineAccountId: ids[1], expenseAccountId: ids[2], centerId: ids[3], accountCode, centerName, previous };
}

function removeFinanceMappingFixture(fixture) {
  const sqlUuid = (value) => value ? `'${value}'::uuid` : "null";
  const restoreMovements = (rows = []) => rows.map((movement) =>
    `update public.movimentos_financeiros set conta_id = ${sqlUuid(movement.conta_id)}, centro_custo_id = ${sqlUuid(movement.centro_custo_id)} where id = '${movement.id}'::uuid;`,
  ).join(" ");
  const restoreLivraria = fixture.previous.livraria
    ? `update public.livraria_financeiro_configuracoes set conta_receita_id = ${sqlUuid(fixture.previous.livraria.conta_receita_id)}, centro_custo_id = ${sqlUuid(fixture.previous.livraria.centro_custo_id)} where id is true;`
    : `delete from public.livraria_financeiro_configuracoes where id is true and conta_receita_id = '${fixture.accountId}'::uuid;`;
  const restoreBiblioteca = fixture.previous.biblioteca
    ? `update public.biblioteca_financeiro_configuracoes set conta_receita_id = ${sqlUuid(fixture.previous.biblioteca.conta_receita_id)}, centro_custo_id = ${sqlUuid(fixture.previous.biblioteca.centro_custo_id)}, conta_despesa_aquisicao_id = ${sqlUuid(fixture.previous.biblioteca.conta_despesa_aquisicao_id)}, centro_custo_aquisicao_id = ${sqlUuid(fixture.previous.biblioteca.centro_custo_aquisicao_id)} where id is true;`
    : `delete from public.biblioteca_financeiro_configuracoes where id is true and (conta_receita_id = '${fixture.fineAccountId}'::uuid or conta_despesa_aquisicao_id = '${fixture.expenseAccountId}'::uuid);`;
  const restoreAllMovementMappings = [
    ...restoreMovements(fixture.previous.livraria_movements),
    ...restoreMovements(fixture.previous.biblioteca_fines),
    ...restoreMovements(fixture.previous.biblioteca_acquisitions),
  ].join(" ");
  runLocalSql(`begin; ${restoreLivraria} ${restoreBiblioteca} ${restoreAllMovementMappings} delete from public.plano_contas where id in ('${fixture.accountId}'::uuid, '${fixture.fineAccountId}'::uuid, '${fixture.expenseAccountId}'::uuid); delete from public.centros_custo where id = '${fixture.centerId}'::uuid; commit;`, "Não foi possível restaurar as configurações financeiras anteriores");
  const remaining = runLocalSql(
    `select (select count(*) from public.plano_contas where id in ('${fixture.accountId}'::uuid, '${fixture.fineAccountId}'::uuid, '${fixture.expenseAccountId}'::uuid)) + (select count(*) from public.centros_custo where id = '${fixture.centerId}'::uuid)`,
    "Não foi possível confirmar a limpeza das classificações financeiras sintéticas",
  ).trim();
  if (remaining !== "0") throw new Error(`A limpeza deixou ${remaining} classificações financeiras sintéticas.`);
}

function removeAcquisitionBudgetFixture(title) {
  const safeTitle = title.replaceAll("'", "''");
  runLocalSql(
    `begin; delete from public.financeiro_orcamento_eventos event using public.financeiro_orcamentos budget where event.orcamento_id = budget.id and budget.nome = '${safeTitle}'; delete from public.financeiro_orcamentos where nome = '${safeTitle}' and modulo = 'biblioteca_aquisicoes' and not exists (select 1 from public.financeiro_orcamento_compromissos commitment where commitment.orcamento_id = financeiro_orcamentos.id); commit;`,
    "Não foi possível remover o orçamento sintético após o smoke",
  );
  const remaining = runLocalSql(
    `select count(*) from public.financeiro_orcamentos where nome = '${safeTitle}' and modulo = 'biblioteca_aquisicoes'`,
    "Não foi possível confirmar a limpeza do orçamento sintético",
  ).trim();
  if (remaining !== "0") throw new Error("A limpeza não removeu o orçamento sintético ou ele já recebeu compromisso.");
}

function createFinanceSourceFixture(runId) {
  const title = `QA origem financeira ${runId}`;
  const userOutput = runLocalSql(
    "select id::text from auth.users where email = 'fixture-livraria@geef.local'",
    "A fixture local da Livraria não foi encontrada",
  );
  const userId = userOutput.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (!userId) throw new Error("A fixture local da Livraria não possui um ID válido.");
  const sql = `begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '${userId}', true);
with product as materialized (
  select (public.store_create_product('${title}', null, null, null, 1, 2, null, 12.50, null)).id as product_id
), sale as materialized (
  select product.product_id,
    (public.store_register_movement(product.product_id, null, 'venda', 1, null, null, 'pix', 'pago', null)).id as movement_id
  from product
)
select product_id || '|' || movement_id from sale;
commit;`;
  const output = runLocalSql(sql, "Não foi possível criar a venda sintética pela RPC da Livraria");
  const match = output.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\|([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  if (!match) {
    removeFinanceSourceFixture({ title });
    throw new Error("A venda sintética não retornou os identificadores de QA esperados.");
  }
  const fixture = { productId: match[1], movementId: match[2], title };
  financeSourceFixture = fixture;
  const ledgerOutput = runLocalSql(
    `select id::text from public.movimentos_financeiros where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria' and origem_id = '${match[2]}'::uuid`,
    "A venda sintética não criou um lançamento conciliado no razão",
  );
  const ledgerId = ledgerOutput.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (!ledgerId) throw new Error("A venda sintética não possui identificador do lançamento financeiro.");
  fixture.ledgerId = ledgerId;
  return fixture;
}

function removeFinanceSourceFixture(fixture) {
  const sql = fixture.productId && fixture.movementId
    ? `begin;
delete from public.movimentos_financeiros
where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria' and origem_id = '${fixture.movementId}'::uuid;
delete from public.movimentos_livraria where id = '${fixture.movementId}'::uuid;
delete from public.movimentos_livraria where produto_id = '${fixture.productId}'::uuid;
delete from public.produtos_livraria where id = '${fixture.productId}'::uuid;
commit;`
    : `begin;
delete from public.movimentos_financeiros
where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria'
  and origem_id in (select id from public.movimentos_livraria where produto_id in (select id from public.produtos_livraria where titulo = '${fixture.title}'));
delete from public.movimentos_livraria where produto_id in (select id from public.produtos_livraria where titulo = '${fixture.title}');
delete from public.produtos_livraria where titulo = '${fixture.title}';
commit;`;
  runLocalSql(sql, "Não foi possível remover os registros sintéticos do Financeiro");
}

const browser = await chromium.launch({ headless: true });
let financeSourceFixture;
let financeMappingFixture;
let budgetFixtureTitle;
let catalogImportFixture;
let marcImportFixture;
let inventoryImportFixture;
let inventoryReportFixture;
let opacPaginationFixture;
let opacVisibilityFixture;
let quickReturnFixture;
let reservationCheckoutFixture;
let visitorFixture;
try {
  const results = [];
  opacVisibilityFixture = createOpacVisibilityFixture(randomUUID());
  const publicContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const publicPage = await publicContext.newPage();
  const publicCatalogResponse = await publicPage.goto(`${baseUrl}/biblioteca/livros`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const bookLink = publicPage.getByRole("link", { name: "Acervo sintético de QA", exact: true });
  if (publicCatalogResponse?.status() !== 200 || await bookLink.count() !== 1) {
    throw new Error("O catálogo público não exibiu o título sintético de QA.");
  }
  const catalogCover = publicPage.getByRole("img", { name: "Capa de Acervo sintético de QA" });
  await catalogCover.scrollIntoViewIfNeeded();
  await catalogCover.evaluate((image) => image.decode());
  if (await catalogCover.count() !== 1 || !(await catalogCover.evaluate((image) => image.complete && image.naturalWidth > 0))) {
    throw new Error("O OPAC não carregou a capa pública permitida do título sintético.");
  }
  const detailHref = await bookLink.getAttribute("href");
  if (!detailHref || !/^\/biblioteca\/livros\/[0-9a-f-]+$/i.test(detailHref)) {
    throw new Error("O link público da obra não aponta para uma rota de detalhe válida.");
  }
  const detailResponse = await publicPage.goto(new URL(detailHref, baseUrl).toString(), { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (detailResponse?.status() !== 200) throw new Error(`O detalhe público da obra retornou HTTP ${detailResponse?.status() ?? "sem resposta"}.`);
  const detailSchema = JSON.parse((await publicPage.locator('script[type="application/ld+json"]').innerText()).trim());
  if (detailSchema["@type"] !== "Book" || detailSchema.name !== "Acervo sintético de QA") {
    throw new Error("A página pública do livro não publicou Schema.org Book válido.");
  }
  const modsHref = await publicPage.getByRole("link", { name: "Ficha MODS XML" }).getAttribute("href");
  const modsResponse = modsHref ? await publicPage.request.get(new URL(modsHref, baseUrl).toString()) : null;
  const modsBody = await modsResponse?.text();
  if (modsResponse?.status() !== 200
    || !modsResponse.headers()["content-type"]?.includes("application/mods+xml")
    || !modsBody?.includes("<mods ")
    || !modsBody.includes("Acervo sintético de QA")) {
    throw new Error("A ficha MODS XML pública não retornou os metadados da obra visível.");
  }
  results.push({ route: modsHref ?? "/api/biblioteca/mods/[id]", title: "Ficha bibliográfica pública MODS XML" });
  const detailCover = publicPage.getByRole("img", { name: "Capa de Acervo sintético de QA" });
  await detailCover.scrollIntoViewIfNeeded();
  await detailCover.evaluate((image) => image.decode());
  if (await detailCover.count() !== 1 || !(await detailCover.evaluate((image) => image.complete && image.naturalWidth > 0))) {
    throw new Error("O detalhe público não exibiu a capa permitida da obra.");
  }
  results.push({ route: new URL(publicPage.url()).pathname, title: "Detalhe do livro com JSON-LD" });
  const feedResponse = await fetch(`${baseUrl}/api/biblioteca/rss`);
  const feedBody = await feedResponse.text();
  const feedItems = (feedBody.match(/<item>/g) ?? []).length;
  if (feedResponse.status !== 200
    || !feedResponse.headers.get("content-type")?.includes("application/rss+xml")
    || !feedBody.includes("Biblioteca GEEF — Novidades do acervo")
    || feedItems < 1 || feedItems > 50) {
    throw new Error(`O feed RSS público da Biblioteca não retornou de 1 a 50 obras públicas recentes (itens=${feedItems}).`);
  }
  results.push({ route: "/api/biblioteca/rss", title: "Feed RSS do catálogo público" });
  opacPaginationFixture = createOpacPaginationFixture(randomUUID());
  const paginationQuery = new URLSearchParams({ titulo: opacPaginationFixture.prefix });
  const paginationResponse = await publicPage.goto(`${baseUrl}/biblioteca/livros?${paginationQuery}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const paginationCards = publicPage.locator("article.biblioteca-book-card");
  if (paginationResponse?.status() !== 200
    || await paginationCards.count() !== 24
    || await publicPage.getByText("27 livros encontrados", { exact: true }).count() !== 1
    || await publicPage.getByRole("navigation", { name: "Paginação do catálogo" }).getByText("Página 1 de 2", { exact: true }).count() !== 1) {
    throw new Error("A primeira página do OPAC não apresentou 24 de 27 obras com o total e a página corretos.");
  }
  await publicPage.getByRole("link", { name: "Próxima página", exact: true }).click();
  await publicPage.waitForURL((url) => url.searchParams.get("page") === "2" && url.searchParams.get("titulo") === opacPaginationFixture.prefix, { timeout: 10_000 });
  if (await paginationCards.count() !== 3
    || await publicPage.getByRole("navigation", { name: "Paginação do catálogo" }).getByText("Página 2 de 2", { exact: true }).count() !== 1
    || await publicPage.getByRole("link", { name: "Página anterior", exact: true }).count() !== 1) {
    throw new Error("A última página do OPAC não apresentou os 3 registros restantes ou perdeu o filtro.");
  }
  results.push({ route: "/biblioteca/livros?page=2", title: "Paginação pública com filtros preservados (24 + 3 obras)" });
  const availabilityQuery = new URLSearchParams({
    titulo: opacPaginationFixture.prefix,
    disponibilidade: "disponiveis",
    ordem: "titulo_desc",
  });
  const availabilityResponse = await publicPage.goto(`${baseUrl}/biblioteca/livros?${availabilityQuery}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const availabilityCards = publicPage.locator("article.biblioteca-book-card");
  if (availabilityResponse?.status() !== 200
    || await availabilityCards.count() !== 3
    || await publicPage.getByText("3 livros encontrados", { exact: true }).count() !== 1
    || await publicPage.locator("#biblioteca-books-availability").inputValue() !== "disponiveis"
    || await publicPage.locator("#biblioteca-books-sort").inputValue() !== "titulo_desc"
    || !(await availabilityCards.first().innerText()).includes("03")
    || !(await availabilityCards.last().innerText()).includes("01")) {
    throw new Error("O filtro público de disponibilidade não retornou os três exemplares livres com o total correto.");
  }
  results.push({ route: "/biblioteca/livros?disponibilidade=disponiveis", title: "OPAC filtrado por exemplares disponíveis" });

  const visibilityQuery = new URLSearchParams({ titulo: opacVisibilityFixture.prefix });
  const visibilityResponse = await publicPage.goto(`${baseUrl}/biblioteca/livros?${visibilityQuery}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (visibilityResponse?.status() !== 200
    || await publicPage.locator("article.biblioteca-book-card").count() !== 1
    || await publicPage.getByRole("link", { name: `${opacVisibilityFixture.prefix} destaque`, exact: true }).count() !== 1
    || await publicPage.getByRole("link", { name: `${opacVisibilityFixture.prefix} oculta`, exact: true }).count() !== 0
    || await publicPage.getByText("1 livro encontrado", { exact: true }).count() !== 1) {
    throw new Error("O OPAC não ocultou o registro não publicado antes de calcular o total.");
  }
  const hiddenDetailResponse = await publicPage.goto(`${baseUrl}/biblioteca/livros/${opacVisibilityFixture.hiddenId}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (hiddenDetailResponse?.status() !== 404) throw new Error("O detalhe direto da obra oculta não retornou 404.");
  const hiddenModsResponse = await publicPage.request.get(`${baseUrl}/api/biblioteca/mods/${opacVisibilityFixture.hiddenId}`);
  if (hiddenModsResponse.status() !== 404) throw new Error("A ficha MODS direta da obra oculta não retornou 404.");
  const hiddenRssBody = await (await fetch(`${baseUrl}/api/biblioteca/rss`)).text();
  if (hiddenRssBody.includes(`${opacVisibilityFixture.prefix} oculta`)) {
    throw new Error("O feed público RSS incluiu uma obra oculta no OPAC.");
  }
  const homeResponse = await publicPage.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (homeResponse?.status() !== 200
    || await publicPage.getByRole("heading", { name: "Livros em destaque", exact: true }).count() !== 1
    || await publicPage.getByRole("link", { name: new RegExp(opacVisibilityFixture.prefix) }).count() !== 1) {
    throw new Error("A página inicial não apresentou somente a obra destacada e visível.");
  }
  results.push({ route: "/biblioteca/livros e /", title: "Visibilidade OPAC, detalhe oculto e destaque na home" });
  await publicContext.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(`${page.url()}: ${error.message}`));
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  await page.waitForURL("**/admin/biblioteca", { timeout: 15_000 });
  inventoryReportFixture = { id: randomUUID(), date: `${new Date().getUTCFullYear() + 100 + Math.floor(Math.random() * 100)}-01-01` };
  runLocalSql(`insert into public.biblioteca_inventarios (id, titulo, estado, iniciado_por, total_snapshot, iniciado_em) select '${inventoryReportFixture.id}'::uuid, 'QA resumo de inventário ${inventoryReportFixture.id}', 'concluido', id, 2, '${inventoryReportFixture.date}'::date from auth.users where email = '${email}'; insert into public.biblioteca_inventario_itens (inventario_id, codigo, resultado) values ('${inventoryReportFixture.id}'::uuid, 'QA-REPORT-LOC', 'localizado'), ('${inventoryReportFixture.id}'::uuid, 'QA-REPORT-MISS', 'nao_localizado'), ('${inventoryReportFixture.id}'::uuid, 'QA-REPORT-EXTRA', 'extra');`, "Não foi possível criar o inventário sintético do relatório");
  const reportDateParams = `from=${inventoryReportFixture.date}&to=${inventoryReportFixture.date}`;
  const reportPageResponse = await page.goto(`${baseUrl}/admin/biblioteca/relatorios?${reportDateParams}&datasets=acervo&metrics=obrasAtivas`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const pdfLink = page.getByRole("link", { name: "Baixar PDF", exact: true });
  const pdfHref = await pdfLink.getAttribute("href");
  if (reportPageResponse?.status() !== 200 || !pdfHref) throw new Error("O relatório não mostrou a exportação PDF com a sessão autorizada.");
  const pdfResponse = await page.request.get(new URL(pdfHref, baseUrl).toString());
  const pdfBytes = await pdfResponse.body();
  if (pdfResponse.status() !== 200 || pdfResponse.headers()["content-type"] !== "application/pdf"
    || pdfResponse.headers()["cache-control"] !== "private, no-store"
    || pdfBytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error(`A exportação PDF protegida falhou (${pdfResponse.status()}).`);
  }
  results.push({ route: "/api/admin/biblioteca/relatorios/pdf", title: "PDF paginado privado com sessão autenticada" });
  const inventoryReportResponse = await page.goto(`${baseUrl}/admin/biblioteca/relatorios?${reportDateParams}&datasets=inventario&metrics=`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const inventoryReportText = await page.locator("main").innerText();
  if (inventoryReportResponse?.status() !== 200 || !inventoryReportText.includes("Inventário do acervo")) {
    throw new Error("O relatório não exibiu o conjunto de inventário para a sessão autorizada.");
  }
  const inventoryCsvResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/relatorios?${reportDateParams}&datasets=inventario&metrics=`);
  const inventoryCsv = await inventoryCsvResponse.text();
  const normalizedInventoryCsv = inventoryCsv.replace(/^\uFEFF/, "");
  if (inventoryCsvResponse.status() !== 200
    || !normalizedInventoryCsv.includes('"tipo","indicador","valor"')
    || !normalizedInventoryCsv.includes('"inventario","concluido","1"')
    || !normalizedInventoryCsv.includes("esperados: 2; localizados: 1; não localizados: 1; extras: 1; pendentes: 0")) {
    throw new Error(`A exportação CSV do inventário falhou (${inventoryCsvResponse.status()}).`);
  }
  const inventoryPdfResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/relatorios/pdf?datasets=inventario&metrics=`);
  const inventoryPdfBytes = await inventoryPdfResponse.body();
  if (inventoryPdfResponse.status() !== 200 || inventoryPdfBytes.subarray(0, 5).toString("ascii") !== "%PDF-"
    || !inventoryPdfResponse.headers()["cache-control"]?.includes("no-store")) {
    throw new Error(`A exportação PDF do inventário falhou (${inventoryPdfResponse.status()}).`);
  }
  results.push({ route: "/admin/biblioteca/relatorios?datasets=inventario", title: "Resumo operacional de inventário em tela, CSV e PDF" });
  const serialReportResponse = await page.goto(`${baseUrl}/admin/biblioteca/relatorios?datasets=seriados&metrics=`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const serialReportText = await page.locator("main").innerText();
  if (serialReportResponse?.status() !== 200 || !serialReportText.includes("Assinaturas e fascículos")) {
    throw new Error("O relatório não exibiu o conjunto de seriados para a sessão autorizada.");
  }
  const serialCsvResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/relatorios?datasets=seriados&metrics=`);
  const serialCsv = (await serialCsvResponse.text()).replace(/^\uFEFF/, "");
  if (serialCsvResponse.status() !== 200 || !serialCsv.includes('"tipo","indicador","valor"')) {
    throw new Error(`A exportação CSV de seriados falhou (${serialCsvResponse.status()}).`);
  }
  const serialPdfResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/relatorios/pdf?datasets=seriados&metrics=`);
  const serialPdfBytes = await serialPdfResponse.body();
  if (serialPdfResponse.status() !== 200 || serialPdfBytes.subarray(0, 5).toString("ascii") !== "%PDF-"
    || !serialPdfResponse.headers()["cache-control"]?.includes("no-store")) {
    throw new Error(`A exportação PDF de seriados falhou (${serialPdfResponse.status()}).`);
  }
  results.push({ route: "/admin/biblioteca/relatorios?datasets=seriados", title: "Resumo de assinaturas e fascículos em tela, CSV e PDF" });
  const acquisitionsReportResponse = await page.goto(`${baseUrl}/admin/biblioteca/relatorios?datasets=aquisicoes&metrics=`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const acquisitionsReportText = await page.locator("main").innerText();
  if (acquisitionsReportResponse?.status() !== 200 || !acquisitionsReportText.includes("Aquisições — resumo operacional")) {
    throw new Error("O relatório não exibiu o conjunto operacional de aquisições para a sessão autorizada.");
  }
  const acquisitionsCsvResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/relatorios?datasets=aquisicoes&metrics=`);
  const acquisitionsCsv = (await acquisitionsCsvResponse.text()).replace(/^\uFEFF/, "");
  if (acquisitionsCsvResponse.status() !== 200 || !acquisitionsCsv.includes('"tipo","indicador","valor"')) {
    throw new Error(`A exportação CSV operacional de aquisições falhou (${acquisitionsCsvResponse.status()}).`);
  }
  const acquisitionsPdfResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/relatorios/pdf?datasets=aquisicoes&metrics=`);
  const acquisitionsPdfBytes = await acquisitionsPdfResponse.body();
  if (acquisitionsPdfResponse.status() !== 200 || acquisitionsPdfBytes.subarray(0, 5).toString("ascii") !== "%PDF-"
    || !acquisitionsPdfResponse.headers()["cache-control"]?.includes("no-store")) {
    throw new Error(`A exportação PDF operacional de aquisições falhou (${acquisitionsPdfResponse.status()}).`);
  }
  results.push({ route: "/admin/biblioteca/relatorios?datasets=aquisicoes", title: "Resumo operacional de aquisições em tela, CSV e PDF" });
  const hiddenAdminResponse = await page.goto(`${baseUrl}/admin/biblioteca?search=${encodeURIComponent(opacVisibilityFixture.prefix)}&visibility=ocultas`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (hiddenAdminResponse?.status() !== 200
    || await page.getByText(`${opacVisibilityFixture.prefix} oculta`, { exact: true }).count() !== 1
    || await page.getByText(`${opacVisibilityFixture.prefix} destaque`, { exact: true }).count() !== 0) {
    throw new Error("O filtro administrativo de obras ocultas não preservou o escopo de busca.");
  }
  await page.goto(`${baseUrl}/admin/biblioteca/${opacVisibilityFixture.hiddenId}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator('input[name="opac_visivel"]').check();
  await page.locator('input[name="destaque_opac"]').check();
  const opacSettingsResponse = page.waitForResponse((response) =>
    response.request().method() === "POST"
      && new URL(response.url()).pathname === `/admin/biblioteca/${opacVisibilityFixture.hiddenId}`,
  { timeout: 15_000 });
  await page.getByRole("button", { name: "Salvar exibição pública", exact: true }).click();
  const opacSettingsResult = await opacSettingsResponse;
  if (opacSettingsResult.status() !== 303) throw new Error(`A atualização da visibilidade não redirecionou com sucesso (${opacSettingsResult.status()}).`);
  const updatedPublicPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const updatedHomeResponse = await updatedPublicPage.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (updatedHomeResponse?.status() !== 200
    || await updatedPublicPage.getByRole("link", { name: new RegExp(`${opacVisibilityFixture.prefix} oculta`) }).count() !== 1) {
    throw new Error("A ação autorizada não publicou o destaque atualizado na página inicial.");
  }
  await updatedPublicPage.close();
  results.push({ route: `/admin/biblioteca/${opacVisibilityFixture.hiddenId}`, title: "Edição RBAC da visibilidade e destaque da obra" });
  quickReturnFixture = createQuickReturnFixture(randomUUID());
  reservationCheckoutFixture = createReservationCheckoutFixture(randomUUID());

  for (const route of routes) {
    const routeUrl = `${baseUrl}${route}`;
    let response = await page.goto(routeUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (!response) {
      response = await page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 });
    }
    const headings = page.locator("main h1, [role=main] h1, h1");
    await headings.first().waitFor({ state: "visible", timeout: 10_000 });
    const headingCount = await headings.count();
    const title = (await headings.first().innerText()).trim();
    if (response?.status() !== 200) {
      throw new Error(`${route}: HTTP ${response?.status() ?? "sem resposta"} após navegação e uma recarga; página atual ${page.url()}.`);
    }
    if (new URL(page.url()).pathname !== route) throw new Error(`${route}: redirecionou para ${page.url()}.`);
    if (headingCount !== 1 || !title) throw new Error(`${route}: esperado um h1 visível, encontrados ${headingCount}.`);
    if (["/admin/biblioteca/catalogo-remoto", "/admin/biblioteca/regras", "/admin/biblioteca/acervo-digital"].includes(route)) {
      await page.waitForLoadState("load", { timeout: 15_000 });
    }
    if (route === "/admin/biblioteca") {
      for (const label of [
        "Adicionar obra",
        "Intercâmbio entre bibliotecas",
        "Importar bibliografia CSV",
        "Importar exemplares CSV",
      ]) {
        if (await page.getByRole("link", { name: label, exact: true }).count() !== 1) {
          throw new Error(`O operador da Biblioteca não recebeu o atalho protegido ${label}.`);
        }
      }
      const exportForm = page.locator('form[action="/api/admin/biblioteca/catalogo/exportar"]');
      if (await page.getByRole("heading", { name: "Exportar catálogo em CSV", exact: true }).count() !== 1
        || await exportForm.count() !== 1
        || await exportForm.locator('select[name="tipo"] option').count() !== 2
        || await exportForm.locator('input[name="inicio"]').getAttribute("max") !== "1000000"
        || await exportForm.locator('input[name="limite"]').getAttribute("max") !== "100000") {
        throw new Error("A exportação CSV não exibiu seleção de catálogo e limites de lote para operadores.");
      }
      if (await page.locator('select[name="sort"] option').count() !== 4
        || await page.locator('select[name="direction"] option').count() !== 2
        || await page.getByRole("columnheader", { name: "ISBN", exact: true }).count() !== 1) {
        throw new Error("A lista do catálogo não exibiu os controles de ordenação e a coluna ISBN.");
      }
      await page.locator('select[name="sort"]').selectOption("exemplares");
      await page.locator('select[name="direction"]').selectOption("desc");
      await page.getByRole("button", { name: "Aplicar", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("sort") === "exemplares"
        && url.searchParams.get("direction") === "desc", { timeout: 10_000 });
      if (await page.locator("tbody tr").count() === 0) {
        throw new Error("A lista ordenada do catálogo não renderizou resultados.");
      }
    }
    if (route === "/admin/biblioteca/cadastros") {
      if (await page.getByRole("link", { name: "Padrões de código de exemplares", exact: true }).count() !== 1) {
        throw new Error("Cadastros da Biblioteca não oferece manutenção dos padrões de código de exemplares.");
      }
    }
    if (route === "/admin/biblioteca/cadastros/padroes-codigo") {
      if (await page.getByRole("heading", { name: "Novo padrão", exact: true }).count() !== 1
        || await page.locator('input[name="largura_numero"]').inputValue() !== "5") {
        throw new Error("A manutenção de padrões não exibiu o formulário e a largura numérica padrão.");
      }
    }
    if (route === "/admin/biblioteca/emprestimos/novo") {
      const dueDate = await page.locator('input[name="prazo_devolucao"]').inputValue();
      const policyHint = await page.locator('input[name="prazo_devolucao"]').locator("xpath=following-sibling::p").innerText();
      if (dueDate !== "" || !policyHint.includes("regra do tipo de associação, material e coleção")) {
        throw new Error("Novo empréstimo não delega o cálculo do prazo à regra efetiva selecionada.");
      }
    }
    if (route === "/admin/biblioteca/visitas") {
      if (await page.locator('input[name="quantidade"]').count() !== 1
        || await page.locator('select[name="tipo"] option[value="associado"]').count() !== 1
        || await page.locator('select[name="tipo"] option[value="visitante"]').count() !== 1
        || await page.getByRole("heading", { name: "Resumo do período", exact: true }).count() !== 1
        || (await page.locator("main").innerText()).match(/\b(?:CPF|documento|e-mail|IP)\b/i)) {
        throw new Error("O contador de visitas não mostra as categorias, a consulta ou a minimização de dados esperadas.");
      }
    }
    if (route === "/admin/biblioteca/associados") {
      const exportLink = page.getByRole("link", { name: "Exportar CSV", exact: true });
      if (await exportLink.count() !== 1 || !(await exportLink.getAttribute("href"))?.startsWith("/api/admin/biblioteca/associados/exportar")) {
        throw new Error("A lista de associados não oferece a exportação CSV protegida.");
      }
    }
    if (route === "/admin/biblioteca/regras") {
      const settingsTabs = page.getByRole("tablist", { name: "Configurações da Biblioteca", exact: true });
      const expectedSettingsTabs = [
        ["Circulação", "circulacao"],
        ["Multas", "multas"],
        ["Lembretes", "lembretes"],
        ["Regras por associação e acervo", "regras-especificas"],
        ["Calendário de fechamentos", "fechamentos"],
      ];
      if (await settingsTabs.count() !== 1) throw new Error("A tela de regras não exibe a navegação das configurações da Biblioteca.");
      for (const [label, sectionId] of expectedSettingsTabs) {
        const tab = settingsTabs.getByRole("tab", { name: label, exact: true });
        if (await tab.count() !== 1 || await tab.getAttribute("aria-controls") !== sectionId) {
          throw new Error(`A aba de configuração ${label} não aponta para sua seção específica.`);
        }
        await tab.click();
        await page.waitForFunction(([tabId, panelId]) => (
          document.getElementById(tabId)?.getAttribute("aria-selected") === "true"
          && document.getElementById(panelId)?.hidden === false
        ), [`biblioteca-tab-${sectionId}`, sectionId], { timeout: 3_000 });
        if (await tab.getAttribute("aria-selected") !== "true" || !(await page.locator(`#${sectionId}`).isVisible())) {
          throw new Error(`A aba de configuração ${label} não abriu sua seção.`);
        }
      }
      const otherSettings = page.getByRole("navigation", { name: "Outras configurações da Biblioteca", exact: true });
      for (const [label, href] of [
        ["Tipos de associação", "/admin/biblioteca/associados/tipos"],
        ["Financeiro", "/admin/financeiro/configuracoes/biblioteca"],
      ]) {
        const tab = otherSettings.getByRole("link", { name: label, exact: true });
        if (await tab.count() !== 1 || await tab.getAttribute("href") !== href) {
          throw new Error(`A aba ${label} não aponta para sua tela específica.`);
        }
      }
      if (await page.locator('input[name="data"]').count() !== 1 || await page.locator('input[name="motivo"]').count() !== 1) {
        throw new Error("Regras da Biblioteca não exibem o formulário de fechamentos.");
      }
      if (await page.locator('input[name="lembretes_email_ativos"]').count() !== 1
        || await page.locator('input[name="lembrete_emprestimo_dias_antecedencia"]').count() !== 1
        || await page.locator('input[name="lembrete_associacao_dias_antecedencia"]').count() !== 1) {
        throw new Error("Regras da Biblioteca não exibem a configuração de lembretes por e-mail.");
      }
      const specificRulesTab = settingsTabs.getByRole("tab", { name: "Regras por associação e acervo", exact: true });
      await specificRulesTab.click();
      await page.waitForFunction(() => document.getElementById("regras-especificas")?.hidden === false, { timeout: 3_000 });
      if (await page.getByRole("heading", { name: "Regras por associação e acervo" }).count() !== 1
        || await page.locator('select[name="tipo_associacao_id"]').count() !== 1
        || await page.locator('select[name="tipo_material_id"]').count() !== 1
        || await page.locator('select[name="colecao_id"]').count() !== 1) {
        throw new Error("Regras da Biblioteca não exibem os três critérios de circulação.");
      }
      await page.screenshot({ path: ".local-geef/qa-biblioteca-calendario.png", fullPage: true });
    }
    if (route === "/admin/biblioteca/associados/tipos" && await page.locator('input[name="vigencia_padrao_dias"]').count() < 1) {
      throw new Error("Tipos de associação não exibem o formulário de vigência e política de reservas.");
    }
    if (route === "/admin/biblioteca/aquisicoes") {
      const createDraft = await page.getByRole("button", { name: "Criar rascunho", exact: true }).count();
      const supplierSetup = await page.getByText("Cadastre um fornecedor ativo em Cadastros do catálogo antes de abrir um pedido.", { exact: true }).count();
      if (await page.getByRole("button", { name: "Salvar regra", exact: true }).count() !== 1
        || (createDraft !== 1 && supplierSetup !== 1)) {
        throw new Error("A tela de aquisições não expõe a configuração nem explica a ausência de fornecedor ao operador.");
      }
    }
    if (route === "/admin/biblioteca/emprestimos"
      && await page.getByRole("link", { name: "Adicionar empréstimo", exact: true }).count() !== 1) {
      throw new Error("A listagem de empréstimos não oferece cadastro ao operador da Biblioteca.");
    }
    if (route === "/admin/biblioteca/reservas"
      && await page.getByRole("link", { name: "Adicionar reserva", exact: true }).count() !== 1) {
      throw new Error("A listagem de reservas não oferece criação ao operador da Biblioteca.");
    }
    if (route === "/admin/biblioteca/cadastros"
      && await page.locator('form input[name="nome"]').count() < 1) {
      throw new Error("Cadastros do catálogo não oferecem manutenção ao operador da Biblioteca.");
    }
    if (route === "/admin/biblioteca/inventarios"
      && await page.getByRole("button", { name: "Criar snapshot e começar", exact: true }).count() !== 1) {
      throw new Error("O operador da Biblioteca não recebeu a criação de sessão de inventário.");
    }
    if (route === "/admin/biblioteca/inventarios") {
      const code = `QA-LOTE-${randomUUID()}`;
      const title = `Inventário lote QA ${randomUUID()}`;
      await page.locator('input[name="titulo"]').fill(title);
      await page.getByRole("button", { name: "Criar snapshot e começar", exact: true }).click();
      await page.waitForURL(/\/admin\/biblioteca\/inventarios\/[0-9a-f-]+$/i, { timeout: 15_000 });
      const inventoryId = new URL(page.url()).pathname.split("/").at(-1);
      if (!inventoryId) throw new Error("A sessão de inventário QA não retornou identificador.");
      inventoryImportFixture = { id: inventoryId };
      await page.locator('input[type="file"][name="arquivo"]').setInputFiles({
        name: "codigos-inventario-qa.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(`codigo\n${code}\n${code}\n`, "utf8"),
      });
      await page.getByRole("button", { name: "Importar códigos", exact: true }).click();
      try {
        await page.getByRole("status").filter({ hasText: "0 exemplares localizados, 1 código extra e 1 repetição ignorada" }).waitFor({ state: "visible", timeout: 15_000 });
      } catch {
        const state = await page.locator("main").innerText().catch(() => "conteúdo principal indisponível");
        throw new Error(`A importação da lista de inventário não exibiu os totais esperados em ${page.url()}. Estado visível: ${state.slice(0, 1_500)}`);
      }
      const importedCount = runLocalSql(`select count(*) from public.biblioteca_inventario_itens where inventario_id = '${inventoryId}' and codigo = '${code}' and resultado = 'extra'`, "Não foi possível confirmar a importação da lista de inventário").trim();
      if (importedCount !== "1") throw new Error("A importação do inventário não preservou exatamente um código extra.");
      results.push({ route: "/admin/biblioteca/inventarios → importar lista", title: "Importação de códigos extras e duplicatas verificadas" });
    }
    if (route === "/admin/biblioteca/seriados"
      && await page.getByRole("button", { name: "Criar assinatura e previsões", exact: true }).count() !== 1) {
      throw new Error("O operador da Biblioteca não recebeu a criação de assinaturas de periódicos.");
    }
    if (route === "/admin/biblioteca/seriados/frequencias"
      && await page.getByRole("button", { name: "Adicionar", exact: true }).count() !== 1) {
      throw new Error("O operador da Biblioteca não recebeu a manutenção das periodicidades.");
    }
    if (route === "/admin/biblioteca/catalogo-remoto"
      && await page.getByRole("button", { name: "Adicionar fonte", exact: true }).count() !== 1) {
      throw new Error("A operação de fontes SLiMS P2P não foi exibida ao bibliotecário.");
    }
    if (route === "/admin/biblioteca/catalogo-remoto") {
      marcImportFixture = {
        title: `Obra MARC importada QA ${randomUUID()}`,
        author: `Autor MARC QA ${randomUUID()}`,
        isbn: `978${randomUUID().replaceAll("-", "").slice(0, 10).replace(/[a-f]/g, (character) => String(Number.parseInt(character, 16) % 10))}`,
      };
      const marcXml = `<collection xmlns="http://www.loc.gov/MARC21/slim"><record>
        <controlfield tag="001">qa-browser-marc-001</controlfield>
        <datafield tag="020"><subfield code="a">${marcImportFixture.isbn}</subfield></datafield>
        <datafield tag="100"><subfield code="a">${marcImportFixture.author}</subfield></datafield>
        <datafield tag="245"><subfield code="a">${marcImportFixture.title}</subfield></datafield>
        <datafield tag="260"><subfield code="b">Editora MARC QA</subfield><subfield code="c">2026</subfield></datafield>
      </record></collection>`;
      await page.locator('input[type="file"][name="arquivo"]').setInputFiles({
        name: "catalogo-qa.marcxml",
        mimeType: "application/xml",
        buffer: Buffer.from(marcXml, "utf8"),
      });
      await page.getByRole("button", { name: "Validar prévia", exact: true }).click();
      const reviewLink = page.getByRole("link", { name: "Revisar individualmente", exact: true });
      try {
        await reviewLink.waitFor({ state: "visible", timeout: 10_000 });
      } catch {
        const state = await page.locator("main").innerText().catch(() => "conteúdo principal indisponível");
        throw new Error(`A prévia MARC não exibiu o link de revisão individual. Estado visível: ${state.slice(0, 2_000)}`);
      }
      const reviewUrl = new URL(await reviewLink.getAttribute("href") ?? "", baseUrl);
      if (reviewUrl.pathname !== "/admin/biblioteca/nova-obra"
        || reviewUrl.searchParams.get("origem") !== "marcxml"
        || reviewUrl.searchParams.get("titulo") !== marcImportFixture.title
        || reviewUrl.searchParams.get("autor") !== marcImportFixture.author
        || reviewUrl.searchParams.get("isbn") !== marcImportFixture.isbn) {
        throw new Error("A prévia MARC não preservou os campos bibliográficos no link de revisão.");
      }
      const reviewedPagesText = await page.locator("main").innerText();
      if (!reviewedPagesText.includes("1 novo(s), 0 já existente(s)")) throw new Error("A prévia MARC não calculou os totais de obras novas e existentes.");
      await page.getByRole("checkbox", { name: new RegExp("Revisei os 1 registros da prévia") }).check();
      await page.getByRole("button", { name: "Importar 1 obra(s) nova(s)", exact: true }).click();
      await page.getByRole("status").filter({ hasText: "Importação concluída: 1 obra(s) criada(s)" }).waitFor({ state: "visible", timeout: 15_000 });
      const persisted = runLocalSql(`select count(*) from public.obras where titulo = '${marcImportFixture.title}' and autor = '${marcImportFixture.author}'`, "Não foi possível confirmar a gravação transacional MARC").trim();
      if (persisted !== "1") throw new Error("A importação autenticada MARC não criou exatamente uma obra no banco local.");

      const reviewResponse = await page.goto(reviewUrl.toString(), { waitUntil: "domcontentloaded", timeout: 30_000 });
      if (reviewResponse?.status() !== 200
        || await page.locator('input[name="titulo"]').inputValue() !== marcImportFixture.title
        || await page.locator('input[name="autor"]').inputValue() !== marcImportFixture.author
        || await page.locator('input[name="isbn"]').inputValue() !== marcImportFixture.isbn
        || await page.locator('input[name="editora"]').inputValue() !== "Editora MARC QA"
        || await page.locator('input[name="ano_publicacao"]').inputValue() !== "2026") {
        throw new Error("A revisão individual MARC não pré-preencheu os campos da prévia.");
      }
      results.push({ route: "/admin/biblioteca/catalogo-remoto → importação MARC", title: "Prévia autenticada, confirmação e gravação transacional verificadas" });
    }
    if (route === "/admin/biblioteca/acervo-digital"
      && await page.getByRole("button", { name: "Adicionar anexo", exact: true }).count() !== 1) {
      throw new Error("O envio de anexos digitais não foi exibido ao operador da Biblioteca.");
    }
    if (route === "/admin/biblioteca/acervo-digital/integridade"
      && (!(await page.locator("main").innerText()).includes("Objetos sem referência")
        || !(await page.locator("main").innerText()).includes("Metadados divergentes"))) {
      throw new Error("A auditoria do Storage não mostrou órfãos e divergências de metadados.");
    }
    if (route === "/admin/biblioteca/associados") {
      if (await page.getByRole("columnheader", { name: "Circulação" }).count() !== 1
        || await page.getByRole("button", { name: /Bloquear circulação|Liberar circulação/ }).count() < 1) {
        throw new Error("Associados não exibem o bloqueio separado de circulação.");
      }
    }
    if (route === "/admin/biblioteca/acervo-digital") {
      const visibility = page.locator('form select[name="visibilidade"]');
      if (await visibility.locator('option[value="associados"]').count() !== 1) {
        throw new Error("Acervo digital não oferece visibilidade limitada aos associados.");
      }
      await visibility.selectOption("associados");
      const allowedTypes = page.locator('form select[name="tipos_associacao"]');
      await allowedTypes.waitFor({ state: "attached", timeout: 5_000 });
      if (await allowedTypes.count() !== 1 || !(await allowedTypes.evaluate((element) => element.hasAttribute("required")))) {
        throw new Error("Anexo de associados não exige seleção de tipo de associação.");
      }
      const hasActiveType = (await allowedTypes.locator("option").count()) > 0;
      const submit = page.locator('form button[type="submit"]');
      if (!hasActiveType && !(await submit.isDisabled())) {
        throw new Error("Upload para associados ficou ativo sem tipo de associação configurado.");
      }
      if (!hasActiveType && !(await page.getByText("Cadastre um tipo ativo em Biblioteca → Associados → Tipos de associação antes de publicar para associados.").isVisible())) {
        throw new Error("Acervo digital não explica como habilitar acesso para associados.");
      }
    }
    if (route === "/admin/biblioteca/importar-catalogo") {
      if (await page.locator('input[type="file"][accept=".csv,text/csv"]').count() !== 1
        || await page.getByRole("button", { name: "Validar e mostrar prévia" }).count() !== 1) {
        throw new Error("Importação de bibliografia não oferece arquivo CSV e prévia.");
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
    if (mobileWidth.content > mobileWidth.viewport + 1) throw new Error(`${route} excede viewport móvel: ${mobileWidth.content}/${mobileWidth.viewport}px.`);
    if (route === "/admin/biblioteca/regras") {
      await page.screenshot({ path: ".local-geef/qa-biblioteca-calendario-mobile.png", fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    results.push({ route, title });
  }

  await page.goto(`${baseUrl}/admin/biblioteca/reservas/nova`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator('#biblioteca-loan-person').selectOption(reservationCheckoutFixture.personId);
  await page.locator('select[name="obra_id"]').selectOption(reservationCheckoutFixture.workId);
  await page.getByRole("button", { name: "Criar Reserva" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/biblioteca/reservas", { timeout: 15_000 });
  reservationCheckoutFixture.reservationId = runLocalSql(
    `select id::text from public.reservas where pessoa_id = '${reservationCheckoutFixture.personId}' and obra_id = '${reservationCheckoutFixture.workId}' and status = 'aguardando' order by criado_em desc limit 1`,
    "Não foi possível localizar a reserva criada pela interface",
  ).trim();
  if (!/^[0-9a-f-]{36}$/i.test(reservationCheckoutFixture.reservationId)) throw new Error("A interface não criou a reserva de QA.");
  const reservationDetailResponse = await page.goto(`${baseUrl}/admin/biblioteca/reservas/${reservationCheckoutFixture.reservationId}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const confirmReservation = page.locator('form button[type="submit"]').filter({ hasText: "Confirmar" });
  if (await confirmReservation.count() !== 1) {
    const reservationState = runLocalSql(
      `select reserva.status || '|' || exemplar.situacao || '|' || coalesce((select string_agg(status.codigo || ':' || status.ativo || ':' || status.impede_emprestimo || ':' || status.controlado_circulacao, ',') from public.biblioteca_situacoes_exemplares status where status.codigo = exemplar.situacao), 'missing') from public.reservas reserva join public.exemplares exemplar on exemplar.id = '${reservationCheckoutFixture.copyId}'::uuid where reserva.id = '${reservationCheckoutFixture.reservationId}'::uuid`,
      "Não foi possível inspecionar a reserva antes da confirmação",
    ).trim();
    const pageText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "<body sem texto renderizado>");
    throw new Error(`O detalhe da reserva não mostrou a confirmação automática (${reservationState}); HTTP ${reservationDetailResponse?.status() ?? "sem resposta"}; URL ${page.url()}; título ${await page.title()}; página: ${pageText.slice(0, 700)}`);
  }
  await confirmReservation.click();
  await page.waitForURL((url) => url.pathname === "/admin/biblioteca/reservas", { timeout: 15_000 });
  const assignedCopyId = runLocalSql(
    `select exemplar_id::text from public.reservas where id = '${reservationCheckoutFixture.reservationId}'::uuid and status = 'confirmado'`,
    "Não foi possível verificar o exemplar atribuído automaticamente",
  ).trim();
  if (assignedCopyId !== reservationCheckoutFixture.copyId) throw new Error(`O rodízio atribuiu ${assignedCopyId || "nenhum exemplar"}, esperado ${reservationCheckoutFixture.copyId}.`);
  const confirmedRow = page.getByRole("row").filter({ hasText: reservationCheckoutFixture.title });
  const confirmedRowText = await confirmedRow.first().innerText().catch(() => "");
  if (await confirmedRow.count() !== 1 || !confirmedRowText.includes("Aguardando retirada")) {
    const rowState = runLocalSql(
      `select reserva.status || '|' || coalesce(exemplar.situacao, '') from public.reservas reserva left join public.exemplares exemplar on exemplar.id = reserva.exemplar_id where reserva.id = '${reservationCheckoutFixture.reservationId}'`,
      "Não foi possível inspecionar o estado da reserva após confirmação",
    ).trim();
    throw new Error(`A fila da Biblioteca não mostrou a reserva confirmada como aguardando retirada (${rowState}); linha: ${confirmedRowText.slice(0, 300)}.`);
  }
  await page.goto(`${baseUrl}/admin/biblioteca/reservas/${reservationCheckoutFixture.reservationId}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const checkoutLink = page.getByRole("link", { name: "Registrar retirada e criar empréstimo", exact: true });
  await checkoutLink.waitFor({ state: "visible", timeout: 15_000 });
  if (await checkoutLink.count() !== 1) throw new Error("O detalhe da reserva confirmada não oferece registrar a retirada.");
  await checkoutLink.click();
  await page.waitForURL((url) => url.pathname === "/admin/biblioteca/emprestimos/novo", { timeout: 15_000 });
  const checkoutPath = new URL(page.url()).pathname;
  const checkoutPerson = await page.locator('input[name="pessoa_id"]').inputValue().catch(() => "ausente");
  const checkoutCopy = await page.locator('input[name="exemplar_id"]').inputValue().catch(() => "ausente");
  if (checkoutPath !== "/admin/biblioteca/emprestimos/novo"
    || checkoutPerson !== reservationCheckoutFixture.personId
    || checkoutCopy !== reservationCheckoutFixture.copyId) {
    throw new Error(`O formulário de empréstimo não manteve o titular e o exemplar da reserva confirmada (${checkoutPath}|${checkoutPerson}|${checkoutCopy}).`);
  }
  await page.getByRole("button", { name: "Registrar Empréstimo" }).click();
  await page.waitForURL((url) => /^\/admin\/biblioteca\/emprestimos\/[0-9a-f-]+$/.test(url.pathname), {
    timeout: 30_000,
    waitUntil: "domcontentloaded",
  });
  const checkoutState = runLocalSql(
    `select reserva.status || '|' || exemplar.situacao || '|' || count(emprestimo.id)::text from public.reservas reserva join public.exemplares exemplar on exemplar.id = reserva.exemplar_id left join public.emprestimos emprestimo on emprestimo.exemplar_id = exemplar.id and emprestimo.status = 'em_aberto' where reserva.id = '${reservationCheckoutFixture.reservationId}' group by reserva.status, exemplar.situacao`,
    "Não foi possível confirmar a retirada da reserva no banco QA",
  ).trim();
  if (checkoutState !== "retirado|emprestado|1") throw new Error(`A retirada não atualizou atomicamente reserva e exemplar (${checkoutState}).`);
  results.push({ route: `/admin/biblioteca/reservas/${reservationCheckoutFixture.reservationId}`, title: "Retirada de reserva confirmada convertida em empréstimo" });

  const unmatchedImportEmail = `qa-import-sem-pessoa-${randomUUID()}@example.org`;
  const associationImportFile = `email,inicio_em,fim_em\r\n${unmatchedImportEmail},${new Date().toISOString().slice(0, 10)},`;
  const associationImportResponse = await page.goto(`${baseUrl}/admin/biblioteca/associados/importar`, { waitUntil: "load", timeout: 30_000 });
  const associationFileInput = page.locator('input[type="file"][accept=".csv,text/csv"]');
  if (associationImportResponse?.status() !== 200 || await associationFileInput.count() !== 1) {
    const pageText = await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "<body sem texto renderizado>");
    throw new Error(`A tela de importação não carregou o seletor CSV; HTTP ${associationImportResponse?.status() ?? "sem resposta"}; URL ${page.url()}; título ${await page.title()}; página: ${pageText.slice(0, 700)}`);
  }
  await page.locator('input[type="file"][accept=".csv,text/csv"]').setInputFiles({
    name: "associados-qa.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(associationImportFile, "utf8"),
  });
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Validar e mostrar prévia");
    return button && !button.disabled;
  }, undefined, { timeout: 10_000 });
  await page.getByRole("button", { name: "Validar e mostrar prévia", exact: true }).click();
  await page.getByText("Pessoa GEEF não encontrada", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
  if (await page.getByRole("button", { name: "Importar associações válidas", exact: true }).isEnabled()
    || (await page.locator("main").innerText()).includes(unmatchedImportEmail)) {
    throw new Error("A prévia de associados habilitou uma linha sem pessoa GEEF ou expôs o e-mail consultado.");
  }
  const pendingPreviewEmail = `qa-import-pendente-${randomUUID()}@example.org`;
  const pendingPreviewResponse = {
    result: {
      total: 1,
      aplicar: false,
      importadas: 0,
      importaveis: 1,
      ja_existentes: 0,
      com_associacao_ativa: 0,
      pessoa_nao_encontrada: 0,
      pessoa_ambigua: 0,
      pessoa_inativa: 0,
      email_duplicado_arquivo: 0,
      entrada_invalida: 0,
      linhas: [{ linha: 2, resultado: "importavel", status_associacao: "suspenso" }],
    },
  };
  await page.route(`${baseUrl}/api/admin/biblioteca/associados/importar`, (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(pendingPreviewResponse),
  }));
  await page.locator('input[type="file"][accept=".csv,text/csv"]').setInputFiles({
    name: "associados-pendentes-qa.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`member_email,register_date,expire_date,is_pending\r\n${pendingPreviewEmail},${new Date().toISOString().slice(0, 10)},,1`, "utf8"),
  });
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Validar e mostrar prévia");
    return button && !button.disabled;
  }, undefined, { timeout: 10_000 });
  await page.getByRole("button", { name: "Validar e mostrar prévia", exact: true }).click();
  await page.getByText("Pronta para importar suspensa (pendente no SLiMS)", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
  if (!(await page.getByRole("button", { name: "Importar associações válidas", exact: true }).isEnabled())
    || (await page.locator("main").innerText()).includes(pendingPreviewEmail)) {
    throw new Error("A prévia visual não preservou Pending Membership ou expôs o e-mail consultado.");
  }
  await page.unroute(`${baseUrl}/api/admin/biblioteca/associados/importar`);
  results.push({ route: "/admin/biblioteca/associados/importar", title: "Prévia segura e indicador de associação suspensa" });

  const associationExportResponse = await page.request.get(`${baseUrl}/api/admin/biblioteca/associados/exportar`);
  const associationCsv = await associationExportResponse.text();
  if (associationExportResponse.status() !== 200
    || !associationCsv.includes('"pessoa","codigo_carteirinha","tipo_associacao"')
    || /email|cpf|documento|observacao/i.test(associationCsv)) {
    throw new Error("A exportação CSV de associados falhou, não emitiu cabeçalho ou incluiu dados além do escopo mínimo.");
  }
  results.push({ route: "/api/admin/biblioteca/associados/exportar", title: "CSV mínimo de associados protegido por operação" });

  visitorFixture = createVisitorFixture(randomUUID());
  const visitRoute = `${baseUrl}/admin/biblioteca/visitas?de=${visitorFixture.date}&ate=${visitorFixture.date}`;
  await page.goto(visitRoute, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const baselineVisitors = Number(runLocalSql(
    `select coalesce(sum(quantidade), 0)::text from public.biblioteca_visitas where data_visita = '${visitorFixture.date}'::date and tipo = 'visitante'`,
    "Não foi possível ler o total inicial de visitantes",
  ).trim());
  await page.locator('input[name="data_visita"]').fill(visitorFixture.date);
  await page.locator('select[name="tipo"]').selectOption("visitante");
  await page.locator('input[name="quantidade"]').fill("1");
  await page.getByRole("button", { name: "Registrar", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/admin/biblioteca/visitas" && url.searchParams.get("notice") === "success", { timeout: 15_000, waitUntil: "domcontentloaded" });
  captureVisitorEntry(visitorFixture, 1);
  const increasedVisitors = Number(runLocalSql(
    `select coalesce(sum(quantidade), 0)::text from public.biblioteca_visitas where data_visita = '${visitorFixture.date}'::date and tipo = 'visitante'`,
    "Não foi possível confirmar a contagem positiva de visitantes",
  ).trim());
  if (increasedVisitors !== baselineVisitors + 1) throw new Error("O formulário não adicionou a visita ao total diário.");

  await page.locator('input[name="data_visita"]').fill(visitorFixture.date);
  await page.locator('select[name="tipo"]').selectOption("visitante");
  await page.locator('input[name="quantidade"]').fill("-1");
  await page.locator('input[name="motivo_ajuste"]').fill(visitorFixture.reason);
  await page.getByRole("button", { name: "Registrar", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/admin/biblioteca/visitas" && url.searchParams.get("notice") === "success", { timeout: 15_000 });
  captureVisitorEntry(visitorFixture, -1, visitorFixture.reason);
  const restoredVisitors = Number(runLocalSql(
    `select coalesce(sum(quantidade), 0)::text from public.biblioteca_visitas where data_visita = '${visitorFixture.date}'::date and tipo = 'visitante'`,
    "Não foi possível confirmar a correção da contagem de visitantes",
  ).trim());
  if (restoredVisitors !== baselineVisitors) throw new Error("A correção não restaurou o total inicial de visitantes.");

  await page.goto(`${baseUrl}/admin/biblioteca/devolucao-rapida`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator('#codigo-exemplar-devolucao').fill(quickReturnFixture.barcode);
  await page.getByRole("button", { name: "Registrar devolução", exact: true }).click();
  await page.waitForURL((url) => url.pathname.endsWith("/comprovante") && url.searchParams.get("tipo") === "devolucao", { timeout: 15_000 });
  if (await page.getByRole("heading", { name: "Comprovante de devolução", exact: true }).count() !== 1
    || (await page.locator("body").innerText()).includes("fixture-leitura@geef.local")) {
    throw new Error("A devolução rápida não abriu comprovante ou expôs e-mail pessoal.");
  }
  await page.emulateMedia({ media: "print" });
  const printReceiptStyles = await page.locator(".library-circulation-receipt").evaluate((element) => ({
    visibility: getComputedStyle(element).visibility,
    toolbarDisplay: getComputedStyle(document.querySelector(".library-receipt-toolbar")).display,
  }));
  if (printReceiptStyles.visibility !== "visible" || printReceiptStyles.toolbarDisplay !== "none") {
    throw new Error("O comprovante não está preparado para impressão sem os controles da tela.");
  }
  await page.emulateMedia({ media: "screen" });
  const returnedLoan = runLocalSql(
    `select emprestimo.status || '|' || exemplar.situacao from public.emprestimos emprestimo join public.exemplares exemplar on exemplar.id = emprestimo.exemplar_id where emprestimo.id = '${quickReturnFixture.loanId}'::uuid`,
    "Não foi possível confirmar a devolução rápida no banco",
  ).trim();
  if (returnedLoan !== "devolvido|disponivel") throw new Error("A devolução rápida não encerrou o empréstimo nem liberou o exemplar.");
  await page.goto(`${baseUrl}/admin/biblioteca/devolucao-rapida`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator('#codigo-exemplar-devolucao').fill(quickReturnFixture.barcode);
  await page.getByRole("button", { name: "Registrar devolução", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("notice") === "error", { timeout: 15_000 });
  if (new URL(page.url()).searchParams.get("notice_message") !== "Este exemplar não tem empréstimo em aberto.") {
    throw new Error("A devolução rápida repetida não informou que o exemplar já foi devolvido.");
  }
  const quickReturnResult = results.find((result) => result.route === "/admin/biblioteca/devolucao-rapida");
  if (quickReturnResult) quickReturnResult.title = "Devolução por código com comprovante imprimível";

  catalogImportFixture = { title: `QA capa CSV ${randomUUID()}` };
  const coverCsv = `titulo,autores,editora,isbn,assunto,sinopse,capa_url,publico\r\n${catalogImportFixture.title},Equipe QA,,,,,https://covers.openlibrary.org/b/id/12345-M.jpg,Geral`;
  const submitCatalogImport = async (acao, csv) => page.evaluate(async ({ action, content }) => {
    const form = new FormData();
    form.set("arquivo", new File([content], "catalogo-qa.csv", { type: "text/csv" }));
    form.set("acao", action);
    const response = await fetch("/api/admin/biblioteca/catalogo/importar", { method: "POST", body: form });
    return { status: response.status, body: await response.json() };
  }, { action: acao, content: csv });
  const previewResult = await submitCatalogImport("prever", coverCsv);
  if (previewResult.status !== 200 || previewResult.body.novos !== 1 || previewResult.body.total !== 1) {
    throw new Error(`Prévia CSV de capa falhou (${previewResult.status}; ${JSON.stringify(previewResult.body)}).`);
  }
  const importedResult = await submitCatalogImport("importar", coverCsv);
  if (importedResult.status !== 200 || importedResult.body.result?.created !== 1) {
    throw new Error(`Importação CSV de capa falhou (${importedResult.status}; ${JSON.stringify(importedResult.body)}).`);
  }
  const exportedResult = await page.evaluate(async () => {
    const response = await fetch("/api/admin/biblioteca/catalogo/exportar?tipo=bibliografia");
    return { status: response.status, body: await response.text() };
  });
  if (exportedResult.status !== 200 || !exportedResult.body.includes(catalogImportFixture.title)
    || !exportedResult.body.includes("https://covers.openlibrary.org/b/id/12345-M.jpg")) {
    throw new Error(`Exportação CSV não preservou a capa importada (${exportedResult.status}).`);
  }
  const invalidCoverResult = await submitCatalogImport("prever", coverCsv.replace("https://covers.openlibrary.org/b/id/12345-M.jpg", "https://example.org/capa.jpg"));
  if (invalidCoverResult.status !== 400) {
    throw new Error(`Prévia CSV aceitou uma origem de capa não permitida (${invalidCoverResult.status}).`);
  }
  results.push({ route: "/api/admin/biblioteca/catalogo/importar + exportar", title: "Round-trip CSV de capa com allowlist" });

  const financePage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  financePage.on("pageerror", (error) => pageErrors.push(`${financePage.url()}: ${error.message}`));
  await financePage.goto(`${baseUrl}/login?next=%2Fadmin%2Ffinanceiro%2Flancamentos`);
  await financePage.locator("#email").fill(financeEmail);
  await financePage.locator("#password").fill(password);
  await financePage.locator("button.login-submit").click();
  await financePage.waitForURL("**/admin/financeiro/lancamentos", { timeout: 15_000 });
  const deniedAssociationExport = await financePage.request.get(`${baseUrl}/api/admin/biblioteca/associados/exportar`);
  if (deniedAssociationExport.status() !== 403) {
    throw new Error(`O perfil Financeiro acessou a exportação de associados (${deniedAssociationExport.status()}).`);
  }
  financeMappingFixture = createFinanceMappingFixture(randomUUID());
  const financeConfigResponse = await financePage.goto(`${baseUrl}/admin/financeiro/configuracoes/livraria`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  if (financeConfigResponse?.status() !== 200
    || await financePage.getByRole("heading", { name: "Integração contábil da Livraria", exact: true }).count() !== 1) {
    throw new Error(`A configuração financeira da Livraria não abriu (${financeConfigResponse?.status() ?? "sem resposta"}).`);
  }
  if (await financePage.getByRole("navigation", { name: "Configurações financeiras por módulo" }).getByRole("link", { name: "Biblioteca", exact: true }).count() !== 1
    || await financePage.getByRole("navigation", { name: "Configurações financeiras por módulo" }).getByRole("link", { name: "Livraria", exact: true }).getAttribute("aria-current") !== "page") {
    throw new Error("As abas financeiras não identificam a Livraria como a configuração atual.");
  }
  await financePage.locator('select[name="conta_receita_id"]').selectOption(financeMappingFixture.accountId);
  await financePage.locator('select[name="centro_custo_id"]').selectOption(financeMappingFixture.centerId);
  await financePage.getByRole("button", { name: "Salvar integração", exact: true }).click();
  await financePage.waitForURL("**/admin/financeiro/configuracoes/livraria?salvo=1", { timeout: 15_000 });
  const savedMappingCount = runLocalSql(
    `select count(*) from public.livraria_financeiro_configuracoes where id is true and conta_receita_id = '${financeMappingFixture.accountId}'::uuid and centro_custo_id = '${financeMappingFixture.centerId}'::uuid`,
    "Não foi possível conferir a classificação salva da Livraria",
  ).trim();
  if (savedMappingCount !== "1") throw new Error("A tela Financeiro não salvou a conta e o centro de custo sintéticos.");
  results.push({ route: "/admin/financeiro/configuracoes/livraria", title: "Mapeamento financeiro da Livraria" });
  const libraryFinanceConfigResponse = await financePage.goto(`${baseUrl}/admin/financeiro/configuracoes/biblioteca`, {
    waitUntil: "load",
    timeout: 30_000,
  });
  if (libraryFinanceConfigResponse?.status() !== 200
    || await financePage.getByRole("heading", { name: "Integração financeira da Biblioteca", exact: true }).count() !== 1) {
    throw new Error(`A configuração financeira da Biblioteca não abriu (${libraryFinanceConfigResponse?.status() ?? "sem resposta"}).`);
  }
  if (await financePage.getByRole("navigation", { name: "Configurações financeiras por módulo" }).getByRole("link", { name: "Livraria", exact: true }).count() !== 1
    || await financePage.getByRole("navigation", { name: "Configurações financeiras por módulo" }).getByRole("link", { name: "Biblioteca", exact: true }).getAttribute("aria-current") !== "page") {
    throw new Error("As abas financeiras não identificam a Biblioteca como a configuração atual.");
  }
  await financePage.locator('select[name="conta_receita_id"]').selectOption(financeMappingFixture.fineAccountId);
  await financePage.locator('select[name="centro_custo_id"]').selectOption(financeMappingFixture.centerId);
  await financePage.locator("form").nth(0).getByRole("button", { name: "Salvar integração", exact: true }).click();
  await financePage.waitForURL("**/admin/financeiro/configuracoes/biblioteca?salvo=1", { timeout: 15_000 });
  await financePage.waitForLoadState("load", { timeout: 15_000 });
  const acquisitionConfigTab = financePage.getByRole("tab", { name: "Aquisições", exact: true });
  await acquisitionConfigTab.click();
  await financePage.waitForFunction(() => document.getElementById("aquisicoes")?.hidden === false, { timeout: 3_000 });
  await financePage.locator('select[name="conta_despesa_aquisicao_id"]').selectOption(financeMappingFixture.expenseAccountId);
  await financePage.locator('select[name="centro_custo_aquisicao_id"]').selectOption(financeMappingFixture.centerId);
  await financePage.locator("form").nth(1).getByRole("button", { name: "Salvar classificação de aquisições", exact: true }).click();
  await financePage.waitForURL((url) => url.pathname === "/admin/financeiro/configuracoes/biblioteca" && url.searchParams.get("aquisicao") === "salva", { timeout: 15_000 });
  const savedLibraryMappingCount = runLocalSql(
    `select count(*) from public.biblioteca_financeiro_configuracoes where id is true and conta_receita_id = '${financeMappingFixture.fineAccountId}'::uuid and centro_custo_id = '${financeMappingFixture.centerId}'::uuid and conta_despesa_aquisicao_id = '${financeMappingFixture.expenseAccountId}'::uuid and centro_custo_aquisicao_id = '${financeMappingFixture.centerId}'::uuid`,
    "Não foi possível conferir as classificações financeiras da Biblioteca",
  ).trim();
  if (savedLibraryMappingCount !== "1") throw new Error("A tela Financeiro não salvou as classificações de multas e aquisições.");
  results.push({ route: "/admin/financeiro/configuracoes/biblioteca", title: "Mapeamentos financeiros da Biblioteca" });
  const financeAcquisitionReportResponse = await financePage.goto(`${baseUrl}/admin/financeiro/aquisicoes-biblioteca/relatorio`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  if (financeAcquisitionReportResponse?.status() !== 200
    || await financePage.getByRole("heading", { name: "Relatório financeiro de aquisições", exact: true }).count() !== 1) {
    throw new Error(`O relatório financeiro de aquisições não abriu (${financeAcquisitionReportResponse?.status() ?? "sem resposta"}).`);
  }
  const financeAcquisitionCsvResponse = await financePage.request.get(`${baseUrl}/api/admin/financeiro/aquisicoes-biblioteca/relatorio`);
  const financeAcquisitionCsv = await financeAcquisitionCsvResponse.text();
  if (financeAcquisitionCsvResponse.status() !== 200
    || financeAcquisitionCsvResponse.headers()["cache-control"] !== "private, no-store"
    || !financeAcquisitionCsv.replace(/^\uFEFF/, "").includes('"registro";"mes";"forma_pagamento"')
    || !financeAcquisitionCsv.includes("posicao_atual")) {
    throw new Error(`A exportação do relatório financeiro de aquisições falhou (${financeAcquisitionCsvResponse.status()}).`);
  }
  const invalidFinanceAcquisitionPeriod = await financePage.request.get(`${baseUrl}/api/admin/financeiro/aquisicoes-biblioteca/relatorio?from=2027-02-30`);
  if (invalidFinanceAcquisitionPeriod.status() !== 400) throw new Error("O relatório financeiro aceitou uma data inválida.");
  const invalidFinanceAcquisitionPage = await financePage.goto(`${baseUrl}/admin/financeiro/aquisicoes-biblioteca/relatorio?from=2027-02-30`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  const invalidPeriodAlertCount = await financePage.getByRole("alert").filter({ hasText: "O período informado não é válido." }).count();
  const invalidPeriodExportLinkCount = await financePage.getByRole("link", { name: "Exportar CSV", exact: true }).count();
  if (invalidFinanceAcquisitionPage?.status() !== 200
    || invalidPeriodAlertCount !== 1
    || invalidPeriodExportLinkCount !== 0) {
    throw new Error(`A tela de relatório não tratou o período inválido (HTTP ${invalidFinanceAcquisitionPage?.status() ?? "sem resposta"}, alertas ${invalidPeriodAlertCount}, links CSV ${invalidPeriodExportLinkCount}, URL ${financePage.url()}).`);
  }
  const anonymousFinanceAcquisitionReport = await fetch(`${baseUrl}/api/admin/financeiro/aquisicoes-biblioteca/relatorio`);
  if (anonymousFinanceAcquisitionReport.status !== 403) throw new Error("A sessão anônima acessou o relatório financeiro de aquisições.");
  const libraryFinanceAcquisitionReport = await page.request.get(`${baseUrl}/api/admin/financeiro/aquisicoes-biblioteca/relatorio`);
  if (libraryFinanceAcquisitionReport.status() !== 403) throw new Error("O perfil Biblioteca acessou o relatório financeiro de aquisições.");
  results.push({ route: "/admin/financeiro/aquisicoes-biblioteca/relatorio", title: "Relatório financeiro de aquisições; API nega Biblioteca e anônimo" });
  const budgetsResponse = await financePage.goto(`${baseUrl}/admin/financeiro/orcamentos-biblioteca`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  const budgetsHeading = financePage.getByRole("heading", { name: "Orçamentos de aquisições", exact: true });
  if (budgetsResponse?.status() !== 200 || await budgetsHeading.count() !== 1) {
    throw new Error(`A gestão financeira de orçamentos não abriu (${budgetsResponse?.status() ?? "sem resposta"}).`);
  }
  const budgetTitle = budgetFixtureTitle = `QA orçamento ${randomUUID()}`;
  const startDate = new Date().toISOString().slice(0, 10);
  const end = new Date();
  end.setDate(end.getDate() + 30);
  await financePage.locator('[name="nome"]').fill(budgetTitle);
  await financePage.locator('[name="periodo_inicio"]').fill(startDate);
  await financePage.locator('[name="periodo_fim"]').fill(end.toISOString().slice(0, 10));
  await financePage.locator('[name="limite"]').fill("250");
  await financePage.locator('[name="centro_custo_id"]').selectOption(financeMappingFixture.centerId);
  await financePage.getByRole("button", { name: "Criar orçamento", exact: true }).click();
  const budgetCard = financePage.locator(".admin-card").filter({ hasText: budgetTitle });
  await budgetCard.getByText("Ativo", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
  if (!(await budgetCard.innerText()).includes("R$ 250,00") && !(await budgetCard.innerText()).includes("R$ 250,00")) {
    throw new Error("O orçamento criado não exibiu seu limite configurado.");
  }
  const revisedBudgetTitle = `${budgetTitle} revisado`;
  budgetFixtureTitle = revisedBudgetTitle;
  await budgetCard.locator('[name="nome"]').fill(revisedBudgetTitle);
  await budgetCard.locator('[name="limite"]').fill("275");
  await budgetCard.getByRole("button", { name: "Salvar orçamento", exact: true }).click();
  const revisedBudgetCard = financePage.locator(".admin-card").filter({ hasText: revisedBudgetTitle });
  await revisedBudgetCard.getByText("Ativo", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
  if (!(await revisedBudgetCard.innerText()).includes("R$ 275,00") && !(await revisedBudgetCard.innerText()).includes("R$ 275,00")) {
    throw new Error("A atualização do orçamento não alterou o limite exibido.");
  }
  await revisedBudgetCard.getByRole("button", { name: "Desativar orçamento", exact: true }).click();
  await revisedBudgetCard.getByText("Inativo", { exact: true }).waitFor({ state: "visible", timeout: 15_000 });
  await revisedBudgetCard.locator("details summary").click();
  const budgetAuditText = await revisedBudgetCard.locator("details").innerText();
  for (const auditLabel of ["Orçamento criado", "Orçamento alterado", "Orçamento desativado"]) {
    if (!budgetAuditText.includes(auditLabel)) throw new Error(`O histórico financeiro não exibiu o evento “${auditLabel}”.`);
  }
  const budgetFixtureCount = runLocalSql(
    `select count(*) from public.financeiro_orcamentos budget where budget.nome = '${revisedBudgetTitle.replaceAll("'", "''")}' and budget.modulo = 'biblioteca_aquisicoes'`,
    "Não foi possível confirmar o orçamento criado pela tela Financeiro",
  ).trim();
  if (budgetFixtureCount !== "1") throw new Error("A tela Financeiro não persistiu o orçamento de aquisição.");
  const budgetAuditCount = runLocalSql(
    `select count(*) from public.financeiro_orcamento_eventos event join public.financeiro_orcamentos budget on budget.id = event.orcamento_id where budget.nome = '${revisedBudgetTitle.replaceAll("'", "''")}' and event.acao in ('criado', 'alterado', 'desativado')`,
    "Não foi possível conferir a trilha de auditoria do orçamento sintético",
  ).trim();
  if (budgetAuditCount !== "3") throw new Error(`A tela não auditou criação, alteração e desativação do orçamento (${budgetAuditCount}/3).`);
  removeAcquisitionBudgetFixture(revisedBudgetTitle);
  budgetFixtureTitle = undefined;
  results.push({ route: "/admin/financeiro/orcamentos-biblioteca", title: "Cadastro e desativação de orçamento" });
  financeSourceFixture = createFinanceSourceFixture(randomUUID());
  const financeLedgerResponse = await financePage.goto(`${baseUrl}/admin/financeiro/lancamentos?origem=livraria`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  const sourceLedgerCount = runLocalSql(
    `select count(*) from public.movimentos_financeiros where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria' and origem_id = '${financeSourceFixture.movementId}'::uuid`,
    "Não foi possível validar a venda no razão local",
  ).trim();
  const sourceMappingCount = runLocalSql(
    `select count(*) from public.movimentos_financeiros where origem_modulo = 'livraria' and origem_tipo = 'movimento_livraria' and origem_id = '${financeSourceFixture.movementId}'::uuid and conta_id = '${financeMappingFixture.accountId}'::uuid and centro_custo_id = '${financeMappingFixture.centerId}'::uuid`,
    "Não foi possível validar a classificação da venda no razão local",
  ).trim();
  const financeLedgerTitle = (await financePage.locator("h1").first().innerText()).trim();
  const originOptions = await financePage.locator('select[name="origem"] option').evaluateAll((options) =>
    options.map((option) => option.value));
  const financeSourceRow = financePage.getByRole("row").filter({ hasText: financeSourceFixture.title });
  const sourceRowCount = await financeSourceRow.count();
  const sourceRowText = sourceRowCount ? (await financeSourceRow.first().innerText()).trim() : "sem linha sintética";
  if (financeLedgerResponse?.status() !== 200 || !financeLedgerTitle.includes("Lançamentos")
    || sourceRowCount !== 1 || sourceMappingCount !== "1"
    || await financeSourceRow.getByText("Venda da Livraria", { exact: true }).count() !== 1
    || await financeSourceRow.getByRole("link", { name: "Ver detalhes" }).count() !== 1
    || await financeSourceRow.getByRole("link", { name: "Editar" }).count() !== 0) {
    throw new Error(`O razão financeiro não exibiu a venda classificada pela origem (${financeLedgerResponse?.status() ?? "sem resposta"}; origem ${sourceLedgerCount}; classificação ${sourceMappingCount}; ${financeLedgerTitle}; linhas ${sourceRowCount}; ${sourceRowText}).`);
  }
  for (const origin of ["manual", "biblioteca", "livraria"]) {
    if (!originOptions.includes(origin)) throw new Error(`O filtro do razão não oferece a origem ${origin}.`);
  }
  for (const origin of ["eventos", "tarefeiros", "institucional"]) {
    if (originOptions.includes(origin)) throw new Error(`O filtro do razão anuncia a origem ${origin} sem produtor financeiro implementado.`);
  }
  await financePage.setViewportSize({ width: 390, height: 844 });
  const financeMobileWidth = await financePage.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (financeMobileWidth.content > financeMobileWidth.viewport + 1) throw new Error(`Razão Financeiro excede viewport móvel: ${financeMobileWidth.content}/${financeMobileWidth.viewport}px.`);
  await financePage.setViewportSize({ width: 1280, height: 900 });
  await financeSourceRow.getByRole("link", { name: "Ver detalhes" }).click();
  await financePage.waitForURL(`**/admin/financeiro/lancamentos/${financeSourceFixture.ledgerId}`, {
    timeout: 30_000,
    waitUntil: "domcontentloaded",
  });
  await financePage.locator("h1").first().waitFor({ state: "visible", timeout: 30_000 });
  const sourceDetailHeading = await financePage.locator("h1").allTextContents();
  const sourceDetailReadOnly = await financePage.getByText("Lançamento integrado", { exact: true }).count();
  const sourceDetailDelete = await financePage.getByRole("button", { name: "Deletar" }).count();
  const sourceDetailSave = await financePage.getByRole("button", { name: "Salvar alterações" }).count();
  if (await financePage.getByRole("heading", { name: `Venda de livro: ${financeSourceFixture.title}`, exact: true }).count() !== 1
    || sourceDetailReadOnly !== 1 || sourceDetailDelete !== 0 || sourceDetailSave !== 0) {
    throw new Error(`O detalhe integrado está incorreto (h1=${sourceDetailHeading.join("|")}; aviso=${sourceDetailReadOnly}; excluir=${sourceDetailDelete}; salvar=${sourceDetailSave}).`);
  }
  results.push({ route: "/admin/financeiro/lancamentos?origem=livraria", title: "Razão com venda integrada" });
  results.push({ route: `/admin/financeiro/lancamentos/${financeSourceFixture.ledgerId}`, title: "Detalhe integrado somente leitura" });
  const financeHomeResponse = await financePage.goto(`${baseUrl}/admin/financeiro`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const financeHomeHeading = financePage.getByRole("heading", { name: "Financeiro", exact: true });
  await financeHomeHeading.waitFor({ state: "visible", timeout: 10_000 });
  if (financeHomeResponse?.status() !== 200 || await financeHomeHeading.count() !== 1) {
    throw new Error(`O painel financeiro não carregou com a conta sintética (${financeHomeResponse?.status() ?? "sem resposta"}, ${financePage.url()}).`);
  }
  results.push({ route: "/admin/financeiro", title: "Painel Financeiro" });

  const readerPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  readerPage.on("pageerror", (error) => pageErrors.push(`${readerPage.url()}: ${error.message}`));
  await readerPage.goto(`${baseUrl}/login?next=%2Fleitor%2Fhistorico`);
  await readerPage.locator("#email").fill(readerEmail);
  await readerPage.locator("#password").fill(password);
  await readerPage.locator("button.login-submit").click();
  await readerPage.waitForURL("**/leitor/historico", { timeout: 15_000 });
  const readerHistoryResponse = await readerPage.goto(`${baseUrl}/leitor/historico?page=999`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const readerHistoryTitle = (await readerPage.locator("h1").first().innerText()).trim();
  if (readerHistoryResponse?.status() !== 200 || !readerHistoryTitle.includes("Empréstimos devolvidos")) {
    throw new Error("Histórico privado de empréstimos do leitor não carregou.");
  }
  if (await readerPage.getByText("Empréstimo devolvido de exemplo").count() !== 1) {
    throw new Error("O histórico do leitor não exibiu o empréstimo sintético vinculado à própria pessoa.");
  }
  if (await readerPage.getByText("Histórico de outra pessoa QA").count() !== 0) {
    throw new Error("O histórico do leitor exibiu devolução pertencente a outra pessoa.");
  }
  await readerPage.setViewportSize({ width: 390, height: 844 });
  const historyMobileWidth = await readerPage.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (historyMobileWidth.content > historyMobileWidth.viewport + 1) throw new Error(`Histórico do leitor excede viewport móvel: ${historyMobileWidth.content}/${historyMobileWidth.viewport}px.`);
  await readerPage.setViewportSize({ width: 1280, height: 900 });
  await readerPage.goto(`${baseUrl}/leitor`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (await readerPage.getByRole("link", { name: "Ver histórico de devoluções" }).count() !== 1) {
    throw new Error("A área do leitor não oferece acesso ao histórico de empréstimos.");
  }
  results.push({ route: "/leitor/historico", title: readerHistoryTitle });

  const associationResponse = await readerPage.goto(`${baseUrl}/leitor/associacao`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const associationTitle = (await readerPage.locator("h1").first().innerText()).trim();
  if (associationResponse?.status() !== 200 || !associationTitle.includes("Minha associação à Biblioteca")) {
    throw new Error("A carteirinha privada do leitor não carregou.");
  }
  if (await readerPage.locator(".library-membership-card").count() !== 1
    || await readerPage.getByText(/^GEEF-BIB-[0-9]{8,}$/).count() !== 1
    || await readerPage.getByText("Leitor Associado QA").count() !== 0) {
    throw new Error("A carteirinha não ficou limitada à associação da pessoa autenticada.");
  }
  await readerPage.setViewportSize({ width: 390, height: 844 });
  const membershipMobileWidth = await readerPage.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (membershipMobileWidth.content > membershipMobileWidth.viewport + 1) throw new Error(`Carteirinha do leitor excede viewport móvel: ${membershipMobileWidth.content}/${membershipMobileWidth.viewport}px.`);
  results.push({ route: "/leitor/associacao", title: associationTitle });

  const unlinkedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const unlinkedPage = await unlinkedContext.newPage();
  unlinkedPage.on("pageerror", (error) => pageErrors.push(`${unlinkedPage.url()}: ${error.message}`));
  await unlinkedPage.goto(`${baseUrl}/login?next=%2Fleitor%2Fassociacao`);
  await unlinkedPage.locator("#email").fill(unlinkedEmail);
  await unlinkedPage.locator("#password").fill(password);
  await unlinkedPage.locator("button.login-submit").click();
  await unlinkedPage.waitForURL("**/leitor/associacao", { timeout: 15_000 });
  const emptyAssociationResponse = await unlinkedPage.goto(`${baseUrl}/leitor/associacao`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (emptyAssociationResponse?.status() !== 200
    || await unlinkedPage.locator(".library-membership-card").count() !== 0
    || await unlinkedPage.getByText("Sua conta ainda não tem associação à Biblioteca vinculada.").count() !== 1) {
    throw new Error("A conta sem pessoa vinculada não recebeu o estado vazio da associação.");
  }
  results.push({ route: "/leitor/associacao (conta sem associação)", title: "Estado vazio privado" });
  await unlinkedContext.close();

  const anonymousContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const anonymousPage = await anonymousContext.newPage();
  anonymousPage.on("pageerror", (error) => pageErrors.push(`${anonymousPage.url()}: ${error.message}`));
  await anonymousPage.goto(`${baseUrl}/leitor/associacao`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const anonymousUrl = new URL(anonymousPage.url());
  if (anonymousUrl.pathname !== "/login" || anonymousUrl.searchParams.get("next") !== "/leitor/associacao") {
    throw new Error("A rota de carteirinha não redirecionou a sessão anônima para o login.");
  }
  results.push({ route: "/leitor/associacao (sem sessão)", title: "Redirecionamento para login" });

  const protectedPages = await collectProtectedBibliotecaPages("app/admin/biblioteca");
  const pageAccessChecks = await mapInBatches(protectedPages, 6, async (route) => {
    const response = await anonymousContext.request.get(`${baseUrl}${route}`, { maxRedirects: 0, timeout: 30_000 });
    const location = response.headers()["location"] ?? "";
    if (response.status() !== 307 || !location.startsWith("/login?")) {
      throw new Error(`A página administrativa ${route} não redirecionou a sessão anônima para login (${response.status()}).`);
    }
    return route;
  });
  results.push({ route: "Páginas administrativas da Biblioteca (sessão anônima)", title: `${pageAccessChecks.length} páginas redirecionam para login` });

  const protectedApis = await collectProtectedBibliotecaApis("app/api/admin/biblioteca");
  const apiAccessChecks = await mapInBatches(protectedApis, 4, async ([method, route]) => {
    const response = await anonymousContext.request.fetch(`${baseUrl}${route}`, {
      method,
      maxRedirects: 0,
      timeout: 30_000,
    });
    if (response.status() !== 403) {
      throw new Error(`A API ${method} ${route} aceitou ou tratou incorretamente uma sessão anônima (${response.status()}).`);
    }
    return `${method} ${route}`;
  });
  results.push({ route: "APIs administrativas da Biblioteca (sessão anônima)", title: `${apiAccessChecks.length} handlers retornam 403` });
  await anonymousContext.close();

  if (pageErrors.length) throw new Error(`Exceções no navegador: ${pageErrors.join("; ")}`);
  console.log(`Smoke Biblioteca aprovado: ${results.length} grupos de verificação, fluxos autenticados sem exceções e páginas/APIs protegidas para sessão anônima.`);
  for (const result of results) console.log(`${result.route} — ${result.title}`);
} finally {
  await browser.close();
  const cleanupErrors = [];
  for (const cleanup of [
    () => financeSourceFixture && removeFinanceSourceFixture(financeSourceFixture),
    () => financeMappingFixture && removeFinanceMappingFixture(financeMappingFixture),
    () => budgetFixtureTitle && removeAcquisitionBudgetFixture(budgetFixtureTitle),
    () => catalogImportFixture && removeCatalogImportFixture(catalogImportFixture),
    () => marcImportFixture && removeMarcImportFixture(marcImportFixture),
    () => inventoryImportFixture && runLocalSql(`begin; delete from public.biblioteca_inventario_itens where inventario_id = '${inventoryImportFixture.id}'; delete from public.biblioteca_inventarios where id = '${inventoryImportFixture.id}'; commit;`, "Não foi possível remover a sessão sintética de inventário"),
    () => inventoryReportFixture && runLocalSql(`begin; delete from public.biblioteca_inventario_itens where inventario_id = '${inventoryReportFixture.id}'; delete from public.biblioteca_inventarios where id = '${inventoryReportFixture.id}'; commit;`, "Não foi possível remover o inventário sintético do relatório"),
    () => opacPaginationFixture && removeOpacPaginationFixture(opacPaginationFixture),
    () => opacVisibilityFixture && removeOpacVisibilityFixture(opacVisibilityFixture),
    () => quickReturnFixture && removeQuickReturnFixture(quickReturnFixture),
    () => reservationCheckoutFixture && removeReservationCheckoutFixture(reservationCheckoutFixture),
    () => visitorFixture && removeVisitorFixture(visitorFixture),
  ]) {
    try {
      cleanup();
    } catch (error) {
      cleanupErrors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (cleanupErrors.length) throw new AggregateError(cleanupErrors.map((message) => new Error(message)), "Falha na limpeza das fixtures locais de QA.");
}
