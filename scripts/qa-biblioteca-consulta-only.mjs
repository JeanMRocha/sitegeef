import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";

const port = process.env.GEEF_LOCAL_QA_PORT ?? "3501";
const baseUrl = `http://127.0.0.1:${port}`;
const credentials = await readFile(".local-geef/QA_ACCOUNTS.md", "utf8");
const email = credentials.match(/^- (fixture-biblioteca@geef\.local):/m)?.[1];
const password = credentials.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!email || !password) throw new Error("A fixture local da Biblioteca não foi encontrada.");

function runLocalSql(sql, operation) {
  const result = spawnSync("docker", [
    "exec", "supabase_db_geef-biblioteca-local", "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-At", "-c", sql,
  ], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) {
    throw new Error(`${operation}: ${result.stderr || result.error?.message || "psql falhou"}`);
  }
  return result.stdout;
}

function createConsultationOverrideFixture() {
  const snapshot = runLocalSql(
    "select user_record.id::text || '|' || coalesce((select jsonb_object_agg(permission.permission_key, override.permitido) from public.rbac_permission_overrides override join public.rbac_permissions permission on permission.id = override.permission_id where override.user_id = user_record.id and permission.permission_key in ('pode_biblioteca_consultar', 'pode_biblioteca_operar')), '{}'::jsonb)::text from auth.users user_record where user_record.email = '" + email + "'",
    "Não foi possível capturar os overrides anteriores da fixture",
  ).trim();
  const [userId, previousJson] = snapshot.split("|");
  const permissionRows = runLocalSql(
    "select permission_key || '|' || id::text from public.rbac_permissions where permission_key in ('pode_biblioteca_consultar','pode_biblioteca_operar')",
    "Não foi possível localizar as permissões RBAC da Biblioteca",
  ).trim().split(/\r?\n/);
  const permissions = Object.fromEntries(permissionRows.map((row) => row.split("|")));
  const readPermissionId = permissions.pode_biblioteca_consultar;
  const operatePermissionId = permissions.pode_biblioteca_operar;
  if (!/^[0-9a-f-]{36}$/i.test(userId ?? "") || !previousJson
    || !/^[0-9a-f-]{36}$/i.test(readPermissionId ?? "")
    || !/^[0-9a-f-]{36}$/i.test(operatePermissionId ?? "")) {
    throw new Error("A fixture de Biblioteca não retornou os identificadores RBAC esperados.");
  }
  const fixture = { userId, readPermissionId, operatePermissionId, previous: JSON.parse(previousJson) };
  runLocalSql([
    "begin;",
    `insert into public.rbac_permission_overrides (user_id, permission_id, permitido) values ('${userId}'::uuid, '${readPermissionId}'::uuid, true), ('${userId}'::uuid, '${operatePermissionId}'::uuid, false) on conflict (user_id, permission_id) do update set permitido = excluded.permitido;`,
    "commit;",
  ].join("\n"), "Não foi possível aplicar overrides temporários de consulta da Biblioteca");
  try {
    runLocalSql([
      "begin;",
      "set local role authenticated;",
      `select set_config('request.jwt.claim.sub', '${userId}', true);`,
      `select set_config('request.jwt.claims', '{\"sub\":\"${userId}\",\"app_metadata\":{\"perfil\":\"bibliotecario\"}}', true);`,
      "do $$ begin if not public.has_system_permission('pode_biblioteca_consultar') then raise exception 'consulta ausente'; end if; if public.has_system_permission('pode_biblioteca_operar') or public.has_system_permission('pode_biblioteca') then raise exception 'operação concedida'; end if; end $$;",
      "rollback;",
    ].join("\n"), "A fixture não ficou restrita à consulta da Biblioteca");
  } catch (error) {
    removeConsultationOverrideFixture(fixture);
    throw error;
  }
  return fixture;
}

function removeConsultationOverrideFixture(fixture) {
  const restore = (permissionId, key) => fixture.previous[key] === undefined
    ? `delete from public.rbac_permission_overrides where user_id = '${fixture.userId}'::uuid and permission_id = '${permissionId}'::uuid;`
    : `insert into public.rbac_permission_overrides (user_id, permission_id, permitido) values ('${fixture.userId}'::uuid, '${permissionId}'::uuid, ${fixture.previous[key]}) on conflict (user_id, permission_id) do update set permitido = excluded.permitido;`;
  runLocalSql([
    "begin;",
    restore(fixture.readPermissionId, "pode_biblioteca_consultar"),
    restore(fixture.operatePermissionId, "pode_biblioteca_operar"),
    "commit;",
  ].join("\n"), "Não foi possível restaurar os overrides anteriores da fixture");
}

let fixture;
let browser;
try {
  fixture = createConsultationOverrideFixture();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fbiblioteca%2Fcatalogo-remoto`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("button.login-submit").click();
  await page.waitForURL("**/admin/biblioteca/catalogo-remoto", { timeout: 15_000 });

  let response = await page.goto(`${baseUrl}/admin/biblioteca/catalogo-remoto`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (response?.status() !== 200 || await page.getByRole("heading", { name: "Catalogação remota", exact: true }).count() !== 1) {
    throw new Error(`Perfil de consulta não abriu a catalogação remota (${response?.status() ?? "sem resposta"}; ${page.url()}).`);
  }
  if (await page.getByRole("button", { name: "Adicionar fonte", exact: true }).count() !== 0
    || await page.getByRole("link", { name: "Revisar e criar obra", exact: true }).count() !== 0
    || await page.getByRole("link", { name: "Revisar individualmente", exact: true }).count() !== 0
    || await page.getByRole("button", { name: "Validar prévia", exact: true }).count() !== 1) {
    throw new Error("Perfil de consulta recebeu controles de escrita na catalogação remota.");
  }
  const marcImportStatus = await page.evaluate(async () => {
    const form = new FormData();
    form.set("acao", "importar");
    form.set("confirmacao", "sim");
    form.set("arquivo", new Blob([`<collection><record><datafield tag="245"><subfield code="a">Obra MARC consulta-only QA</subfield></datafield></record></collection>`], { type: "application/xml" }), "qa.marcxml");
    return (await fetch("/api/admin/biblioteca/catalogo/importar-marc", { method: "POST", body: form })).status;
  });
  if (marcImportStatus !== 403) throw new Error(`API de importação MARC aceitou perfil somente de consulta (HTTP ${marcImportStatus}).`);

  response = await page.goto(`${baseUrl}/admin/biblioteca/acervo-digital`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (response?.status() !== 200 || await page.getByRole("heading", { name: "Acervo digital", exact: true }).count() !== 1) {
    throw new Error(`Perfil de consulta não abriu o acervo digital (${response?.status() ?? "sem resposta"}; ${page.url()}).`);
  }
  if (await page.getByRole("heading", { name: "Adicionar anexo digital", exact: true }).count() !== 0
    || await page.getByRole("button", { name: "Salvar", exact: true }).count() !== 0
    || await page.getByRole("button", { name: "Excluir arquivo", exact: true }).count() !== 0) {
    throw new Error("Perfil de consulta recebeu controles de escrita no acervo digital.");
  }

  const uploadStatus = await page.evaluate(async () => {
    const form = new FormData();
    return (await fetch("/api/admin/biblioteca/acervo-digital", { method: "POST", body: form })).status;
  });
  if (uploadStatus !== 403) throw new Error(`API de upload aceitou o perfil de consulta (HTTP ${uploadStatus}).`);

  response = await page.goto(`${baseUrl}/admin/biblioteca/interbibliotecas`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  if (response?.status() !== 200 || await page.getByRole("heading", { name: "Intercâmbio entre bibliotecas", exact: true }).count() !== 1) {
    throw new Error(`Perfil de consulta não abriu intercâmbio interbibliotecas (${response?.status() ?? "sem resposta"}; ${page.url()}).`);
  }
  if (await page.getByRole("button", { name: "Cadastrar instituição", exact: true }).count() !== 0
    || await page.getByRole("button", { name: "Registrar solicitação", exact: true }).count() !== 0
    || await page.getByRole("button", { name: "Atualizar situação", exact: true }).count() !== 0) {
    throw new Error("Perfil de consulta recebeu controles de escrita no intercâmbio interbibliotecas.");
  }
  if (pageErrors.length) throw new Error(`Exceções no navegador: ${pageErrors.join("; ")}`);
  console.log("QA RBAC consulta-only aprovado: prévia MARC consultável; gravação MARC e escrita de acervo/intercâmbio negadas com HTTP 403.");
} finally {
  try {
    if (browser) await browser.close();
  } finally {
    if (fixture) removeConsultationOverrideFixture(fixture);
  }
}
