import { readFile } from "node:fs/promises";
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
  "/admin/biblioteca/catalogo-remoto",
  "/admin/biblioteca/regras",
  "/admin/biblioteca/associados",
  "/admin/biblioteca/associados/tipos",
  "/admin/biblioteca/emprestimos",
  "/admin/biblioteca/emprestimos/novo",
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
  const results = [];
  const publicContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const publicPage = await publicContext.newPage();
  const publicCatalogResponse = await publicPage.goto(`${baseUrl}/biblioteca/livros`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const bookLink = publicPage.getByRole("link", { name: "Acervo sintético de QA", exact: true });
  if (publicCatalogResponse?.status() !== 200 || await bookLink.count() !== 1) {
    throw new Error("O catálogo público não exibiu o título sintético de QA.");
  }
  const catalogCover = publicPage.getByRole("img", { name: "Capa de Acervo sintético de QA" });
  if (await catalogCover.count() !== 1 || !(await catalogCover.evaluate((image) => image.complete && image.naturalWidth > 0))) {
    throw new Error("O OPAC não carregou a capa pública permitida do título sintético.");
  }
  await bookLink.click();
  await publicPage.waitForURL("**/biblioteca/livros/*", { timeout: 30_000, waitUntil: "domcontentloaded" });
  const detailSchema = JSON.parse((await publicPage.locator('script[type="application/ld+json"]').innerText()).trim());
  if (detailSchema["@type"] !== "Book" || detailSchema.name !== "Acervo sintético de QA") {
    throw new Error("A página pública do livro não publicou Schema.org Book válido.");
  }
  const detailCover = publicPage.getByRole("img", { name: "Capa de Acervo sintético de QA" });
  if (await detailCover.count() !== 1 || !(await detailCover.evaluate((image) => image.complete && image.naturalWidth > 0))) {
    throw new Error("O detalhe público não exibiu a capa permitida da obra.");
  }
  results.push({ route: new URL(publicPage.url()).pathname, title: "Detalhe do livro com JSON-LD" });
  const feedResponse = await fetch(`${baseUrl}/api/biblioteca/rss`);
  const feedBody = await feedResponse.text();
  if (feedResponse.status !== 200
    || !feedResponse.headers.get("content-type")?.includes("application/rss+xml")
    || !feedBody.includes("Acervo sintético de QA")) {
    throw new Error("O feed RSS público da Biblioteca não incluiu o catálogo sintético.");
  }
  results.push({ route: "/api/biblioteca/rss", title: "Feed RSS do catálogo público" });
  await publicContext.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  await page.waitForURL("**/admin/biblioteca", { timeout: 15_000 });

  for (const route of routes) {
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (route === "/admin/biblioteca/acervo-digital") {
      await page.waitForLoadState("networkidle", { timeout: 15_000 });
    }
    const headings = page.locator("main h1, [role=main] h1, h1");
    await headings.first().waitFor({ state: "visible", timeout: 10_000 });
    const headingCount = await headings.count();
    const title = (await headings.first().innerText()).trim();
    if (response?.status() !== 200) throw new Error(`${route}: HTTP ${response?.status() ?? "sem resposta"}.`);
    if (new URL(page.url()).pathname !== route) throw new Error(`${route}: redirecionou para ${page.url()}.`);
    if (headingCount !== 1 || !title) throw new Error(`${route}: esperado um h1 visível, encontrados ${headingCount}.`);
    if (route === "/admin/biblioteca/emprestimos/novo") {
      const dueDate = await page.locator('input[name="prazo_devolucao"]').inputValue();
      const policyHint = await page.locator('input[name="prazo_devolucao"]').locator("xpath=following-sibling::p").innerText();
      if (dueDate !== "" || !policyHint.includes("regra do tipo de associação, material e coleção")) {
        throw new Error("Novo empréstimo não delega o cálculo do prazo à regra efetiva selecionada.");
      }
    }
    if (route === "/admin/biblioteca/regras") {
      if (await page.locator('input[name="data"]').count() !== 1 || await page.locator('input[name="motivo"]').count() !== 1) {
        throw new Error("Regras da Biblioteca não exibem o formulário de fechamentos.");
      }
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
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
    if (mobileWidth.content > mobileWidth.viewport + 1) throw new Error(`${route} excede viewport móvel: ${mobileWidth.content}/${mobileWidth.viewport}px.`);
    if (route === "/admin/biblioteca/regras") {
      await page.screenshot({ path: ".local-geef/qa-biblioteca-calendario-mobile.png", fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    results.push({ route, title });
  }

  const financePage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  financePage.on("pageerror", (error) => pageErrors.push(error.message));
  await financePage.goto(`${baseUrl}/login?next=%2Fadmin%2Ffinanceiro%2Flancamentos`);
  await financePage.locator("#email").fill(financeEmail);
  await financePage.locator("#password").fill(password);
  await financePage.locator("button.login-submit").click();
  await financePage.waitForURL("**/admin/financeiro/lancamentos", { timeout: 15_000 });
  const financeLedgerResponse = await financePage.goto(`${baseUrl}/admin/financeiro/lancamentos?origem=biblioteca`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  const financeLedgerTitle = (await financePage.locator("h1").first().innerText()).trim();
  const originOptions = await financePage.locator('select[name="origem"] option').evaluateAll((options) =>
    options.map((option) => option.value));
  if (financeLedgerResponse?.status() !== 200 || !financeLedgerTitle.includes("Lançamentos")) {
    throw new Error("O razão financeiro não carregou com o filtro de origem.");
  }
  for (const origin of ["manual", "biblioteca", "livraria", "eventos", "tarefeiros", "institucional"]) {
    if (!originOptions.includes(origin)) throw new Error(`O filtro do razão não oferece a origem ${origin}.`);
  }
  await financePage.setViewportSize({ width: 390, height: 844 });
  const financeMobileWidth = await financePage.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  if (financeMobileWidth.content > financeMobileWidth.viewport + 1) throw new Error(`Razão Financeiro excede viewport móvel: ${financeMobileWidth.content}/${financeMobileWidth.viewport}px.`);
  await financePage.setViewportSize({ width: 1280, height: 900 });
  const financeHomeResponse = await financePage.goto(`${baseUrl}/admin/financeiro`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const financeHomeHeading = financePage.getByRole("heading", { name: "Financeiro", exact: true });
  await financeHomeHeading.waitFor({ state: "visible", timeout: 10_000 });
  if (financeHomeResponse?.status() !== 200 || await financeHomeHeading.count() !== 1) {
    throw new Error(`O painel financeiro não carregou com a conta sintética (${financeHomeResponse?.status() ?? "sem resposta"}, ${financePage.url()}).`);
  }
  results.push({ route: "/admin/financeiro/lancamentos?origem=biblioteca", title: "Razão com filtro por origem" });
  results.push({ route: "/admin/financeiro", title: "Painel Financeiro" });

  const readerPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  readerPage.on("pageerror", (error) => pageErrors.push(error.message));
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
  unlinkedPage.on("pageerror", (error) => pageErrors.push(error.message));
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
  anonymousPage.on("pageerror", (error) => pageErrors.push(error.message));
  await anonymousPage.goto(`${baseUrl}/leitor/associacao`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const anonymousUrl = new URL(anonymousPage.url());
  if (anonymousUrl.pathname !== "/login" || anonymousUrl.searchParams.get("next") !== "/leitor/associacao") {
    throw new Error("A rota de carteirinha não redirecionou a sessão anônima para o login.");
  }
  results.push({ route: "/leitor/associacao (sem sessão)", title: "Redirecionamento para login" });
  await anonymousContext.close();

  if (pageErrors.length) throw new Error(`Exceções no navegador: ${pageErrors.join("; ")}`);
  console.log(`Smoke autenticado Biblioteca e leitor aprovado: ${results.length} rotas, títulos válidos e sem exceções.`);
  for (const result of results) console.log(`${result.route} — ${result.title}`);
} finally {
  await browser.close();
}
