import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const baseUrl = `http://127.0.0.1:${port}`;
const accounts = await readFile(".local-geef/QA_ACCOUNTS.md", "utf8");
const email = accounts.match(/^- (fixture-biblioteca@geef\.local):/m)?.[1];
const password = accounts.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!email || !password) throw new Error("Fixture local da Biblioteca ausente.");

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca`, { waitUntil: "domcontentloaded" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  try {
    await page.waitForURL("**/admin/biblioteca", { timeout: 15_000 });
  } catch {
    const loginMessage = await page.locator("main").innerText().catch(() => "sem mensagem de login");
    throw new Error(`A fixture da Biblioteca não autenticou no QA local: ${loginMessage}`);
  }

  const response = await page.goto(`${baseUrl}/admin/biblioteca/regras`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (response?.status() !== 200) throw new Error(`Regras da Biblioteca responderam HTTP ${response?.status() ?? "sem resposta"}.`);
  const navigation = page.getByRole("navigation", { name: "Configurações da Biblioteca", exact: true });
  if (await navigation.count() !== 1) throw new Error("A tela não apresenta a navegação das configurações da Biblioteca.");

  const sections = [
    ["Circulação", "circulacao"],
    ["Multas", "multas"],
    ["Lembretes", "lembretes"],
    ["Regras por associação e acervo", "regras-especificas"],
    ["Calendário de fechamentos", "fechamentos"],
  ];
  for (const [label, id] of sections) {
    const tab = navigation.getByRole("link", { name: label, exact: true });
    if (await tab.count() !== 1 || await tab.getAttribute("href") !== `#${id}`) {
      throw new Error(`A aba ${label} não aponta para a seção esperada.`);
    }
    await tab.click();
    if (new URL(page.url()).hash !== `#${id}` || !(await page.locator(`#${id}`).isVisible())) {
      throw new Error(`A aba ${label} não abriu sua seção.`);
    }
  }

  for (const [label, href] of [
    ["Tipos de associação", "/admin/biblioteca/associados/tipos"],
    ["Financeiro", "/admin/financeiro/configuracoes/biblioteca"],
  ]) {
    const tab = navigation.getByRole("link", { name: label, exact: true });
    if (await tab.count() !== 1 || await tab.getAttribute("href") !== href) {
      throw new Error(`A aba ${label} não aponta para sua tela específica.`);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const width = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (width.content > width.viewport + 1) throw new Error(`As configurações excedem a tela móvel: ${width.content}/${width.viewport}px.`);
  console.log("Abas de configuração da Biblioteca aprovadas: cinco seções navegáveis, dois destinos específicos e viewport móvel sem overflow.");
} finally {
  await browser.close();
}
