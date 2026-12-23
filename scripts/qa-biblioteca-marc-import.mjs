import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";

const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const baseUrl = `http://127.0.0.1:${port}`;
const accounts = await readFile(".local-geef/QA_ACCOUNTS.md", "utf8");
const email = accounts.match(/^- (fixture-biblioteca@geef\.local):/m)?.[1];
const password = accounts.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!email || !password) throw new Error("A fixture local de operação da Biblioteca não foi encontrada.");

const escapeSql = (value) => value.replaceAll("'", "''");
function runLocalSql(sql, operation) {
  const result = spawnSync("docker", ["exec", "supabase_db_geef-biblioteca-local", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-c", sql], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) throw new Error(`${operation}: ${result.stderr || result.error?.message || "psql falhou"}`);
  return result.stdout.trim();
}

const runId = randomUUID();
const fixture = {
  title: `Obra MARC importada QA ${runId}`,
  author: `Autor MARC QA ${runId}`,
  translator: `Tradutora MARC QA ${runId}`,
  isbn: `978${runId.replaceAll("-", "").slice(0, 10).replace(/[a-f]/g, (character) => String(Number.parseInt(character, 16) % 10))}`,
};
const safeTitle = escapeSql(fixture.title);
const safeAuthor = escapeSql(fixture.author);
const browser = await chromium.launch({ headless: true });
let persisted = false;

try {
  const anonymous = await browser.newContext();
  const denied = await anonymous.request.post(`${baseUrl}/api/admin/biblioteca/catalogo/importar-marc`);
  if (denied.status() !== 403) throw new Error(`A rota MARC anônima retornou HTTP ${denied.status()}, esperado 403.`);
  await anonymous.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca%2Fcatalogo-remoto`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForLoadState("networkidle", { timeout: 15_000 });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  await page.waitForURL((url) => url.pathname === "/admin/biblioteca/catalogo-remoto", { timeout: 15_000 });
  if (new URL(page.url()).pathname === "/login") {
    const loginError = await page.locator(".login-error").innerText().catch(() => "sem mensagem visível");
    throw new Error(`A conta fixture-biblioteca não autenticou no QA local: ${loginError}`);
  }

  const xml = `<collection xmlns="http://www.loc.gov/MARC21/slim"><record>
    <controlfield tag="001">${runId}</controlfield>
    <datafield tag="020"><subfield code="a">${fixture.isbn}</subfield></datafield>
    <datafield tag="100"><subfield code="a">${fixture.author}</subfield></datafield>
    <datafield tag="700"><subfield code="a">${fixture.translator}</subfield><subfield code="e">translator</subfield></datafield>
    <datafield tag="245"><subfield code="a">${fixture.title}</subfield></datafield>
    <datafield tag="650"><subfield code="a">Literatura espírita</subfield></datafield>
    <datafield tag="651"><subfield code="a">Brasil</subfield></datafield>
    <datafield tag="260"><subfield code="b">Editora MARC QA</subfield><subfield code="c">2026</subfield></datafield>
    <datafield tag="300"><subfield code="a">180 páginas</subfield></datafield>
    <datafield tag="050"><subfield code="a">QA100</subfield></datafield>
  </record></collection>`;
  await page.locator('input[type="file"][name="arquivo"]').setInputFiles({ name: "catalogo-qa.marcxml", mimeType: "application/xml", buffer: Buffer.from(xml, "utf8") });
  await page.getByRole("button", { name: "Validar prévia", exact: true }).click();
  await page.getByText("1 novo(s), 0 já existente(s)", { exact: false }).waitFor({ state: "visible", timeout: 15_000 });
  if (await page.getByRole("link", { name: "Revisar individualmente", exact: true }).count() !== 1) {
    throw new Error("A prévia MARC não manteve a revisão individual da obra nova.");
  }
  await page.getByRole("checkbox", { name: /Revisei os 1 registros da prévia/ }).check();
  await page.getByRole("button", { name: /Importar 1 obra\(s\) nova\(s\)/ }).click();
  await page.getByRole("status").filter({ hasText: "Importação concluída: 1 obra(s) criada(s)" }).waitFor({ state: "visible", timeout: 15_000 });
  persisted = true;

  const rows = runLocalSql(`select count(distinct obra.id) || '|' || count(distinct catalogo.id) filter (where catalogo.isbn = '${fixture.isbn}') || '|' || count(distinct authority.id) || '|' || count(distinct authority.id) filter (where link.papel = 'tradutor' and authority.nome = '${escapeSql(fixture.translator)}') || '|' || count(distinct rel.assunto_id) || '|' || count(distinct rel.assunto_id) filter (where rel.principal) from public.obras obra join public.catalogo_livros catalogo on catalogo.id = obra.livro_id left join public.catalogo_livro_autores link on link.livro_id = catalogo.id left join public.catalogo_autores authority on authority.id = link.autor_id left join public.catalogo_livro_assuntos rel on rel.livro_id = catalogo.id where obra.titulo = '${safeTitle}' and obra.autor = '${safeAuthor}'`, "Não foi possível verificar o registro MARC gravado localmente");
  if (rows !== "1|1|2|1|2|1") throw new Error("A RPC não preservou obra, ISBN, autores com papel e dois assuntos com principal no banco local.");
  if (pageErrors.length) throw new Error(`Exceções no navegador durante a importação MARC: ${pageErrors.join("; ")}`);
  console.log("QA MARC autenticado aprovado: prévia, RBAC, confirmação, RPC transacional, dois autores, dois assuntos e um principal verificados.");
} finally {
  await browser.close();
  if (persisted) {
    runLocalSql(`begin; delete from public.catalogo_livro_autores where livro_id in (select id from public.catalogo_livros where titulo = '${safeTitle}' and autor = '${safeAuthor}'); delete from public.obras where titulo = '${safeTitle}' and autor = '${safeAuthor}'; delete from public.catalogo_livros where titulo = '${safeTitle}' and autor = '${safeAuthor}'; commit;`, "Não foi possível remover a fixture MARC local");
  }
}
