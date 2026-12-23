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
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca`, { waitUntil: "networkidle" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  try {
    await page.waitForURL("**/admin/biblioteca", { timeout: 15_000 });
  } catch {
    const loginMessage = await page.locator(".login-error").innerText().catch(() => null)
      ?? await page.locator("main").innerText().catch(() => "sem mensagem de login");
    throw new Error(`A fixture da Biblioteca não autenticou no QA local: ${loginMessage}`);
  }

  const response = await page.goto(`${baseUrl}/admin/biblioteca/regras`, { waitUntil: "networkidle", timeout: 30_000 });
  if (response?.status() !== 200) throw new Error(`Regras da Biblioteca responderam HTTP ${response?.status() ?? "sem resposta"}.`);
  const navigation = page.getByRole("tablist", { name: "Configurações da Biblioteca", exact: true });
  if (await navigation.count() !== 1) {
    const body = (await page.locator("body").innerText()).slice(0, 1200);
    throw new Error(`A tela não apresenta a navegação das configurações da Biblioteca. URL=${page.url()}; tablists=${await page.locator('[role="tablist"]').count()}; conteúdo=${body}`);
  }

  const sections = [
    ["Circulação", "circulacao"],
    ["Multas", "multas"],
    ["Lembretes", "lembretes"],
    ["Regras por associação e acervo", "regras-especificas"],
    ["Calendário de fechamentos", "fechamentos"],
  ];
  for (const [label, id] of sections) {
    const tab = navigation.getByRole("tab", { name: label, exact: true });
    if (await tab.count() !== 1 || await tab.getAttribute("aria-controls") !== id) throw new Error(`A aba ${label} não aponta para o painel esperado.`);
    await tab.click();
    await page.waitForFunction(([tabId, panelId]) => (
      document.getElementById(tabId)?.getAttribute("aria-selected") === "true"
      && document.getElementById(panelId)?.hidden === false
    ), [`biblioteca-tab-${id}`, id], { timeout: 3000 }).catch(() => undefined);
    const selected = await tab.getAttribute("aria-selected");
    const panelVisible = await page.locator(`#${id}`).isVisible();
    if (selected !== "true" || !panelVisible) {
      throw new Error(`A aba ${label} falhou: aria-selected=${selected}, painel visível=${panelVisible}.`);
    }
    for (const [, otherId] of sections.filter(([, otherId]) => otherId !== id)) {
      if (await page.locator(`#${otherId}`).isVisible()) throw new Error(`O painel ${otherId} permaneceu visível ao abrir ${label}.`);
    }
  }
  const firstTab = navigation.getByRole("tab", { name: "Circulação", exact: true });
  await firstTab.focus();
  await page.keyboard.press("ArrowRight");
  const secondTab = navigation.getByRole("tab", { name: "Multas", exact: true });
  if (await secondTab.getAttribute("aria-selected") !== "true" || !(await page.locator("#multas").isVisible())) {
    throw new Error("A navegação por seta não selecionou o próximo painel da Biblioteca.");
  }

  const otherNavigation = page.getByRole("navigation", { name: "Outras configurações da Biblioteca", exact: true });
  for (const [label, href] of [
    ["Tipos de associação", "/admin/biblioteca/associados/tipos"],
    ["Financeiro", "/admin/financeiro/configuracoes/biblioteca"],
  ]) {
    const tab = otherNavigation.getByRole("link", { name: label, exact: true });
    if (await tab.count() !== 1 || await tab.getAttribute("href") !== href) {
      throw new Error(`A aba ${label} não aponta para sua tela específica.`);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const width = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (width.content > width.viewport + 1) throw new Error(`As configurações excedem a tela móvel: ${width.content}/${width.viewport}px.`);

  const deniedFinanceResponse = await page.goto(`${baseUrl}/admin/financeiro/configuracoes/biblioteca`, { waitUntil: "domcontentloaded" });
  if (deniedFinanceResponse?.status() !== 200 || await page.getByRole("heading", { name: "🔒 Módulo Restrito", exact: true }).count() !== 1) {
    throw new Error("O perfil Biblioteca abriu as configurações financeiras ou não recebeu a tela de acesso restrito.");
  }

  const financePage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await financePage.goto(`${baseUrl}/login?next=%2Fadmin%2Ffinanceiro`, { waitUntil: "networkidle" });
  await financePage.locator("#email").fill("fixture-financeiro@geef.local");
  await financePage.locator("#password").fill(password);
  await financePage.locator("button.login-submit").click();
  try {
    await financePage.waitForURL("**/admin/financeiro", { timeout: 15_000 });
  } catch {
    const loginMessage = await financePage.locator(".login-error").innerText().catch(() => null)
      ?? await financePage.locator("main").innerText().catch(() => "sem mensagem de login");
    throw new Error(`A fixture do Financeiro não autenticou no QA local: ${loginMessage}`);
  }

  const financeSettingsResponse = await financePage.goto(`${baseUrl}/admin/financeiro/configuracoes/biblioteca`, {
    waitUntil: "networkidle",
    timeout: 30_000,
  });
  const financeNavigation = financePage.getByRole("navigation", { name: "Configurações financeiras por módulo", exact: true });
  if (financeSettingsResponse?.status() !== 200 || await financeNavigation.count() !== 1
    || await financeNavigation.getByRole("link", { name: "Biblioteca", exact: true }).getAttribute("aria-current") !== "page"
    || await financePage.locator('button[type="submit"]').filter({ hasText: "Salvar integração" }).count() !== 1
    || await financePage.locator('button[type="submit"]').filter({ hasText: "Salvar classificação de aquisições" }).count() !== 1) {
    throw new Error("O perfil Financeiro não abriu as configurações específicas de multas e aquisições da Biblioteca.");
  }

  const libraryFinanceTabs = financePage.getByRole("tablist", { name: "Configurações da Biblioteca", exact: true });
  for (const [label, id] of [["Multas", "multas"], ["Aquisições", "aquisicoes"]]) {
    const tab = libraryFinanceTabs.getByRole("tab", { name: label, exact: true });
    if (await tab.count() !== 1 || await tab.getAttribute("aria-controls") !== id) {
      throw new Error(`A aba financeira ${label} não aponta para a configuração esperada.`);
    }
    await tab.click();
    await financePage.waitForFunction(([tabId, panelId]) => (
      document.getElementById(tabId)?.getAttribute("aria-selected") === "true"
      && document.getElementById(panelId)?.hidden === false
    ), [`biblioteca-tab-${id}`, id], { timeout: 3000 });
    if (await tab.getAttribute("aria-selected") !== "true" || !(await financePage.locator(`#${id}`).isVisible())) {
      throw new Error(`A aba financeira ${label} não abriu sua seção.`);
    }
    for (const otherId of ["multas", "aquisicoes"].filter((otherId) => otherId !== id)) {
      if (await financePage.locator(`#${otherId}`).isVisible()) throw new Error(`O painel ${otherId} permaneceu visível ao abrir ${label}.`);
    }
  }
  await libraryFinanceTabs.getByRole("tab", { name: "Multas", exact: true }).focus();
  await financePage.keyboard.press("ArrowRight");
  if (await libraryFinanceTabs.getByRole("tab", { name: "Aquisições", exact: true }).getAttribute("aria-selected") !== "true") {
    throw new Error("A navegação por teclado não selecionou Aquisições nas configurações financeiras.");
  }

  const bookstoreTab = financeNavigation.getByRole("link", { name: "Livraria", exact: true });
  if (await bookstoreTab.count() !== 1 || await bookstoreTab.getAttribute("href") !== "/admin/financeiro/configuracoes/livraria") {
    throw new Error("A aba de configurações da Livraria não aponta para sua tela específica.");
  }
  await bookstoreTab.click();
  await financePage.waitForURL("**/admin/financeiro/configuracoes/livraria", { timeout: 15_000 });
  if (await financePage.getByRole("heading", { name: "Integração contábil da Livraria", exact: true }).count() !== 1
    || await financeNavigation.getByRole("link", { name: "Livraria", exact: true }).getAttribute("aria-current") !== "page"
    || await financePage.getByRole("button", { name: "Salvar integração", exact: true }).count() !== 1) {
    throw new Error("A aba Livraria não abriu sua configuração específica para o perfil Financeiro.");
  }
  await financePage.setViewportSize({ width: 390, height: 844 });
  const financeWidth = await financePage.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (financeWidth.content > financeWidth.viewport + 1) throw new Error(`As configurações financeiras excedem a tela móvel: ${financeWidth.content}/${financeWidth.viewport}px.`);
  console.log("Configurações aprovadas: cinco abas da Biblioteca e duas abas financeiras acessíveis com painéis exclusivos, destinos específicos, perfil Biblioteca negado no Financeiro, abas Biblioteca/Livraria com perfil Financeiro e sem overflow em 390px.");
} finally {
  await browser.close();
}
