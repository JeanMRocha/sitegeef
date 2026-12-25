import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('local typography and reproducible CI builds', () => {
  const families = [
    { package: 'fraunces', name: 'Fraunces', weights: [500, 600, 700], variable: '--font-heading-next' },
    { package: 'plus-jakarta-sans', name: 'Plus Jakarta Sans', weights: [400, 500, 600, 700], variable: '--font-body-next' },
    { package: 'dancing-script', name: 'Dancing Script', weights: [500, 600], variable: '--font-script-next' },
  ];

  it('loads pinned local font files at the existing families and weights', () => {
    const layout = read('app/layout.tsx');
    const styles = read('styles/globals.css');
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    expect(layout).not.toMatch(/next\/font\/google|fonts\.googleapis\.com|fonts\.gstatic\.com/);

    for (const family of families) {
      const dependency = '@fontsource/' + family.package;
      const version = pkg.dependencies[dependency];
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(lock.packages['node_modules/' + dependency].version).toBe(version);
      expect(styles).toContain(family.variable + ': "' + family.name + '"');
      expect(read('public/licenses/fonts/' + family.package + '.txt')).toContain('SIL Open Font License');

      for (const weight of family.weights) {
        expect(layout).toContain('"' + dependency + '/' + weight + '.css"');
        const css = read('node_modules/' + dependency + '/' + weight + '.css');
        expect(css).toContain("font-family: '" + family.name + "'");
        expect(css).toContain('font-weight: ' + weight);
        expect(css).toContain('unicode-range:');
        expect(css).not.toMatch(/https?:\/\//);
        const latin = 'node_modules/' + dependency + '/files/' + family.package + '-latin-' + weight + '-normal.woff2';
        expect(existsSync(path.join(root, latin))).toBe(true);
      }
    }
  });

  it('keeps independent clean build and requires standalone assets', () => {
    const workflow = read('.github/workflows/deploy.yml');
    const predeploy = workflow.split('  pre-deploy-check:')[1].split('  # NOTIFICAÇÃO FINAL')[0];
    expect(predeploy).not.toContain('matrix:');
    expect(predeploy).toContain('npm ci');
    expect(predeploy).toContain('npm run build');
    expect(predeploy).toContain('NEXT_PUBLIC_SUPABASE_URL: http://127.0.0.1:54321');
    expect(predeploy).toContain('test -s .next/BUILD_ID');
    expect(predeploy).toContain('test -f .next/standalone/server.js');
    expect(predeploy).toContain('test -d .next/standalone/.next/static');
  });

  it('keeps GitHub Actions validation enabled without SSH deployment', () => {
    const workflow = read('.github/workflows/deploy.yml');
    expect(workflow).toContain('name: Build & Validate');
    expect(workflow).toContain('branches:\n      - main');
    expect(workflow).toContain('  validate:');
    expect(workflow).toContain('needs: validate');
    expect(workflow).toContain('needs: [validate, pre-deploy-check]');
    expect(workflow).toContain('SSH deployment: disabled');
    expect(workflow).not.toMatch(/^ {2}deploy:/m);
    expect(workflow).not.toContain('needs.deploy');

    const workflows = readdirSync(path.join(root, '.github/workflows'))
      .filter(file => /\.ya?ml$/.test(file));
    for (const file of workflows) {
      const source = read('.github/workflows/' + file);
      expect(source).not.toMatch(/GEEF_VPS_|SSH_PRIVATE_KEY|ssh-keyscan|\bssh\s+-|\bdeploy\.sh\b|uses:\s+[^\n]+ssh-action/);
    }
  });
});
