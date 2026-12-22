import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const baseUrl = `http://127.0.0.1:${port}`;
const credentials = await readFile(".local-geef/QA_ACCOUNTS.md", "utf8");
const email = credentials.match(/^- (fixture-biblioteca@geef\.local):/m)?.[1];
const password = credentials.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!email || !password) throw new Error("Fixture local da Biblioteca não foi encontrado.");

const routes = [
  "/admin/biblioteca",
  "/admin/biblioteca/catalogo-remoto",
  "/admin/biblioteca/regras",
  "/admin/biblioteca/associados",
  "/admin/biblioteca/emprestimos",
  "/admin/biblioteca/reservas",
  "/admin/biblioteca/multas",
  "/admin/biblioteca/aquisicoes",
  "/admin/biblioteca/inventarios",
  "/admin/biblioteca/seriados",
  "/admin/biblioteca/relatorios",
  "/admin/biblioteca/relatorios/salvos",
  "/admin/biblioteca/cadastros",
  "/admin/biblioteca/acervo-digital",
  "/admin/biblioteca/sistema",
];

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  await page.waitForURL("**/admin/biblioteca", { timeout: 15_000 });

  const results = [];
  for (const route of routes) {
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    const headings = page.locator("main h1, [role=main] h1, h1");
    await headings.first().waitFor({ state: "visible", timeout: 10_000 });
    const headingCount = await headings.count();
    const title = (await headings.first().innerText()).trim();
    if (response?.status() !== 200) throw new Error(`${route}: HTTP ${response?.status() ?? "sem resposta"}.`);
    if (new URL(page.url()).pathname !== route) throw new Error(`${route}: redirecionou para ${page.url()}.`);
    if (headingCount !== 1 || !title) throw new Error(`${route}: esperado um h1 visível, encontrados ${headingCount}.`);
    results.push({ route, title });
  }
  if (pageErrors.length) throw new Error(`Exceções no navegador: ${pageErrors.join("; ")}`);
  console.log(`Smoke autenticado Biblioteca aprovado: ${results.length} rotas, título principal único em cada rota, sem exceções.`);
  for (const result of results) console.log(`${result.route} — ${result.title}`);
} finally {
  await browser.close();
}
