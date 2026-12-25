import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('local typography and reproducible deployment', () => {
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
    const predeploy = workflow.split('  pre-deploy-check:')[1].split('  # PARTE 3:')[0];
    expect(predeploy).not.toContain('matrix:');
    expect(predeploy).toContain('npm ci');
    expect(predeploy).toContain('npm run build');
    expect(predeploy).toContain('NEXT_PUBLIC_SUPABASE_URL: http://127.0.0.1:54321');
    expect(predeploy).toContain('test -s .next/BUILD_ID');
    expect(predeploy).toContain('test -f .next/standalone/server.js');
    expect(predeploy).toContain('test -d .next/standalone/.next/static');
  });

  it('deploys once on success, retries only failures, and does not hide SSH or HTTP errors', () => {
    const workflow = read('.github/workflows/deploy.yml');
    const deploy = workflow.split('  deploy:')[1].split('  # NOTIFICAÇÃO FINAL')[0];
    expect(deploy).not.toContain('matrix:');
    expect(deploy).toContain('set -o pipefail');
    expect(deploy).toContain('for attempt in 1 2 3; do');
    expect(deploy).toMatch(/if ssh[\s\S]*?tee -a deploy\.log; then[\s\S]*?exit 0/);
    expect(deploy).toMatch(/done\s+echo "❌ Deployment failed[\s\S]*?exit 1/);
    expect(deploy).toContain('curl --fail');
    expect(deploy).not.toContain('Health check skipped');
  });
});
