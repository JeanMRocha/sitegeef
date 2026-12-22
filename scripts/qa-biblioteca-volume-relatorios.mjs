import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import { chromium } from "playwright";

const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const server = spawnSync(process.platform === "win32" ? path.resolve("node_modules/supabase/bin/supabase.exe") : "npx",
  process.platform === "win32" ? ["status", "--workdir", ".local-geef", "-o", "env"] : ["supabase", "status", "--workdir", ".local-geef", "-o", "env"],
  { encoding: "utf8", windowsHide: true });
if (server.error || server.status !== 0) throw new Error("Supabase Docker local não está disponível.");
const localEnv = Object.fromEntries(server.stdout.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^"|"$/g, "")]] : [];
}));
const databaseUrl = new URL(localEnv.DB_URL ?? "");
if (!["127.0.0.1", "localhost", "::1"].includes(databaseUrl.hostname)) throw new Error("QA interrompido: o banco não aponta para localhost.");
const credentials = await readFile(".local-geef/QA_ACCOUNTS.md", "utf8");
const email = credentials.match(/^- (fixture-biblioteca@geef\.local):/m)?.[1];
const password = credentials.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!email || !password) throw new Error("Fixture de login da Biblioteca não foi encontrado.");

const db = new Client({ connectionString: localEnv.DB_URL, ssl: false });
const ids = { book: randomUUID(), work: randomUUID(), person: randomUUID(), allowlist: randomUUID(), copies: [] };
const prefix = `QA-VOLUME-${randomUUID().slice(0, 8)}-`;
let previousLimit;
let browser;

try {
  await db.connect();
  const config = await db.query("select limite_emprestimos_pessoa from public.biblioteca_configuracoes where id is true");
  previousLimit = config.rows[0]?.limite_emprestimos_pessoa ?? 0;
  await db.query("begin");
  await db.query("insert into public.pessoas_allowlist (id, nome, email, ativo) values ($1, $2, $3, true)", [ids.allowlist, "Pessoa QA Relatório", `${ids.person}@qa.geef.local`]);
  await db.query("insert into public.pessoas (id, nome, email, status, allowlist_id) values ($1, $2, $3, 'ativo', $4)", [ids.person, "Pessoa QA Relatório", `${ids.person}@qa.geef.local`, ids.allowlist]);
  await db.query("update public.biblioteca_configuracoes set limite_emprestimos_pessoa = 0 where id is true");
  await db.query("insert into public.catalogo_livros (id, titulo, categoria, ativo) values ($1, $2, 'QA', true)", [ids.book, `Relatório de volume QA ${ids.book}`]);
  await db.query("insert into public.obras (id, livro_id, titulo, ativo) values ($1, $2, $3, true)", [ids.work, ids.book, `Relatório de volume QA ${ids.book}`]);
  const exemplars = await db.query(
    "insert into public.exemplares (obra_id, codigo, situacao) select $1, $2 || lpad(item::text, 4, '0'), 'emprestado' from generate_series(1, 205) item returning id",
    [ids.work, prefix],
  );
  ids.copies = exemplars.rows.map((row) => row.id);
  await db.query(
    "insert into public.emprestimos (exemplar_id, pessoa_id, data_retirada, prazo_devolucao, status) select exemplar.id, $1, current_date, current_date + 14, 'em_aberto' from public.exemplares exemplar where exemplar.id = any($2::uuid[])",
    [ids.person, ids.copies],
  );
  await db.query("update public.emprestimos set prazo_devolucao = current_date - 2 where exemplar_id = any($1::uuid[])", [ids.copies.slice(0, 2)]);
  await db.query("commit");

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (error) => { throw error; });
  await page.goto(`http://127.0.0.1:${port}/login?next=%2Fadmin%2Fbiblioteca%2Frelatorios`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  await page.waitForURL(`**/admin/biblioteca/relatorios`, { timeout: 15_000 });
  const today = new Date().toISOString().slice(0, 10);
  const url = new URL(`http://127.0.0.1:${port}/admin/biblioteca/relatorios`);
  url.searchParams.set("from", today);
  url.searchParams.set("to", today);
  url.searchParams.set("datasets", "acervo,abertos,atrasados");
  url.searchParams.set("metrics", "emprestimosAbertosCount");
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  const section = page.locator("section.area-section").filter({ has: page.locator("h2", { hasText: "Empréstimos em aberto" }) });
  const visibleRows = await section.locator("tbody tr").count();
  if (visibleRows !== 200) throw new Error(`A tela deveria limitar a lista resumida a 200 linhas; mostrou ${visibleRows}.`);
  const exportResponse = await page.evaluate(async (search) => {
    const response = await fetch(`/api/admin/biblioteca/relatorios${search}`);
    return { status: response.status, body: await response.text() };
  }, `?${url.searchParams.toString()}`);
  if (exportResponse.status !== 200) throw new Error(`Exportação de relatório respondeu HTTP ${exportResponse.status}.`);
  const exportedRows = exportResponse.body.split(prefix).length - 1;
  if (exportedRows !== 205) throw new Error(`A exportação deveria incluir 205 empréstimos sintéticos; encontrou ${exportedRows}.`);
  const circulationUrl = new URL(`/admin/biblioteca/relatorios/emprestimos?status=abertos&busca=${encodeURIComponent(prefix)}`, `http://127.0.0.1:${port}`);
  const circulationResponse = await page.goto(circulationUrl.toString(), { waitUntil: "domcontentloaded", timeout: 60_000 });
  const circulationRows = page.locator(".library-report-table-wrap tbody tr");
  if (await circulationRows.count() !== 25
    || await page.getByText("205 registros · lista completa com filtros e exportação.", { exact: true }).count() !== 1
    || await page.getByRole("navigation", { name: "Paginação da circulação" }).getByText("Página 1 de 9", { exact: true }).count() !== 1) {
    const rendered = (await page.locator('body').innerText()).slice(0, 1200);
    throw new Error(`A lista completa de circulação não paginou os 205 empréstimos em blocos de 25 (HTTP: ${circulationResponse?.status()}, linhas: ${await circulationRows.count()}, conteúdo: ${rendered}, HTML: ${(await page.content()).slice(0, 1000)}).`);
  }
  await page.getByRole("link", { name: "Próxima", exact: true }).click();
  await page.waitForURL((next) => next.searchParams.get("page") === "2" && next.searchParams.get("busca") === prefix, { timeout: 10_000 });
  if (await circulationRows.count() !== 25) throw new Error("A segunda página da circulação perdeu o termo ou não exibiu os próximos 25 empréstimos.");
  const circulationCsv = await page.evaluate(async (search) => {
    const response = await fetch(`/api/admin/biblioteca/circulacao${search}`);
    return { status: response.status, body: await response.text() };
  }, `?${circulationUrl.searchParams.toString()}`);
  const circulationCsvRows = circulationCsv.body.split(prefix).length - 1;
  if (circulationCsv.status !== 200 || circulationCsvRows !== 205) {
    throw new Error(`A exportação detalhada da circulação respondeu ${circulationCsv.status} e incluiu ${circulationCsvRows} linhas.`);
  }
  await page.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (await page.getByRole("link", { name: "Ver lista completa" }).count() < 2) {
    throw new Error("Os conjuntos de circulação do relatório não oferecem links para as listas completas.");
  }
  const overdueReportLink = await page.getByRole("link", { name: "Ver lista completa" }).first().getAttribute("href");
  const overdueReportParams = new URL(overdueReportLink ?? "", `http://127.0.0.1:${port}`).searchParams;
  if (overdueReportParams.get("status") !== "atrasados"
    || overdueReportParams.get("from") !== today
    || overdueReportParams.get("to") !== today) {
    throw new Error("O atalho para a lista completa não preservou o conjunto e o período do relatório.");
  }
  const overdueUrl = new URL(`/admin/biblioteca/relatorios/emprestimos?status=atrasados&busca=${encodeURIComponent(prefix)}`, `http://127.0.0.1:${port}`);
  await page.goto(overdueUrl.toString(), { waitUntil: "domcontentloaded", timeout: 60_000 });
  const overdueRows = page.locator(".library-report-table-wrap tbody tr");
  const overdueRowCount = await overdueRows.count();
  if (overdueRowCount !== 2 || !(await page.locator("body").innerText()).includes("2 dias")) {
    throw new Error("A lista de atrasados não filtrou os dois prazos vencidos nem calculou os dias de atraso.");
  }
  const overdueCsv = await page.evaluate(async (search) => {
    const response = await fetch(`/api/admin/biblioteca/circulacao${search}`);
    return { status: response.status, body: await response.text() };
  }, `?${overdueUrl.searchParams.toString()}`);
  const overdueCsvRows = overdueCsv.body.split(prefix).length - 1;
  if (overdueCsv.status !== 200 || overdueCsvRows !== 2) {
    throw new Error(`A exportação de atrasados respondeu ${overdueCsv.status} e incluiu ${overdueCsvRows} linhas, esperadas: 2.`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const circulationMobile = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  if (circulationMobile.scrollWidth > circulationMobile.width) throw new Error("A consulta detalhada da circulação excedeu a largura móvel.");
  await page.screenshot({ path: ".local-geef/qa-biblioteca-circulacao-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  await page.screenshot({ path: ".local-geef/qa-biblioteca-relatorios-volume-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "networkidle" });
  const mobile = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  if (mobile.scrollWidth > mobile.width) throw new Error("A página de relatório excedeu a largura do viewport móvel.");
  const tableViewport = await page.getByRole("region", { name: "Empréstimos em aberto, tabela com rolagem horizontal" }).evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    tabIndex: element.tabIndex,
  }));
  if (tableViewport.scrollWidth <= tableViewport.clientWidth || tableViewport.tabIndex !== 0) {
    throw new Error("A tabela de empréstimos não ficou rolável e acessível por teclado no viewport móvel.");
  }
  await page.screenshot({ path: ".local-geef/qa-biblioteca-relatorios-volume-mobile.png", fullPage: true });
  console.log(`Relatórios QA volume aprovados: resumo ${visibleRows}/205; lista completa com 25 + 25/205, CSV detalhado ${circulationCsvRows}/205; atrasados ${overdueRowCount} e CSV ${overdueCsvRows}/2; CSV geral ${exportedRows}/205; consulta móvel ${circulationMobile.width}px sem overflow; tabela rolável em ${mobile.width}px.`);
} finally {
  if (browser) await browser.close();
  if (db._connected) {
    try {
      await db.query("rollback");
      await db.query("begin");
      await db.query("delete from public.biblioteca_emprestimo_eventos where emprestimo_id in (select id from public.emprestimos where exemplar_id = any($1::uuid[]))", [ids.copies]);
      await db.query("delete from public.biblioteca_multas where emprestimo_id in (select id from public.emprestimos where exemplar_id = any($1::uuid[]))", [ids.copies]);
      await db.query("delete from public.emprestimos where exemplar_id = any($1::uuid[])", [ids.copies]);
      await db.query("delete from public.exemplares where id = any($1::uuid[])", [ids.copies]);
      await db.query("delete from public.obras where id = $1", [ids.work]);
      await db.query("delete from public.catalogo_livros where id = $1", [ids.book]);
      await db.query("delete from public.pessoas where id = $1", [ids.person]);
      await db.query("delete from public.pessoas_allowlist where id = $1", [ids.allowlist]);
      await db.query("update public.biblioteca_configuracoes set limite_emprestimos_pessoa = $1 where id is true", [previousLimit ?? 0]);
      await db.query("commit");
    } catch (error) {
      try { await db.query("rollback"); } catch {}
      throw error;
    } finally {
      await db.end();
    }
  }
}
