import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = process.env.GEEF_LOCAL_QA_PORT ?? '3501';
const baseUrl = `http://127.0.0.1:${port}`;
const credentials = await readFile('.local-geef/QA_ACCOUNTS.md', 'utf8');
const password = credentials.match(/^Senha compartilhada: `([^`]+)`/m)?.[1];
if (!password || !/^\d{2,5}$/.test(port)) throw new Error('Conta QA ou porta local inválida.');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });

try {
  await page.goto(`${baseUrl}/login?next=%2Fadmin%2Fusuarios%2Fpapeis`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.locator('#email').fill('fixture-admin@geef.local');
  await page.locator('#password').fill(password);
  await page.locator('button.login-submit').click();
  await page.waitForURL('**/admin/usuarios/papeis', { timeout: 30000 });

  const form = page.locator('form').first();
  const moduleSelect = form.locator('select[name="modulo"]');
  const initialModule = await moduleSelect.inputValue();
  if (initialModule !== 'biblioteca') throw new Error('O novo papel não iniciou no módulo Biblioteca.');

  await moduleSelect.selectOption('geef');
  const globalGroups = await form.locator('fieldset .area-section h3').allTextContents();
  const escalasGroup = form.locator('h3').getByText('escalas', { exact: true }).locator('xpath=..');
  await escalasGroup.locator('input[name="permission_ids"]').first().check();

  await moduleSelect.selectOption('biblioteca');
  const libraryGroups = await form.locator('fieldset .area-section h3').allTextContents();
  const selectedAfterSwitch = await form.locator('input[name="permission_ids"]:checked').count();
  await form.locator('input[name="permission_ids"]').first().check();
  const selectedModules = await form.locator('input[name="permission_ids"]:checked')
    .evaluateAll((inputs) => inputs.map((input) => input.closest('.area-section')?.querySelector('h3')?.textContent));

  if (globalGroups.length < 2 || libraryGroups.length !== 1 || libraryGroups[0] !== 'biblioteca'
    || selectedAfterSwitch !== 0 || selectedModules.length !== 1 || selectedModules[0] !== 'biblioteca') {
    throw new Error(JSON.stringify({ globalGroups, libraryGroups, selectedAfterSwitch, selectedModules }));
  }

  console.log(`RBAC role selector: authenticated module filtering passed (${globalGroups.length} global groups). No form was submitted.`);
} finally {
  await browser.close();
}
