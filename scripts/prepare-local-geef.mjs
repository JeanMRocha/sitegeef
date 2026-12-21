import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'supabase', 'migrations');
const localDir = path.join(root, '.local-geef');
const localSupabaseDir = path.join(localDir, 'supabase');
const localMigrations = path.join(localSupabaseDir, 'migrations');

const names = (await readdir(sourceDir))
  .filter((name) => name.endsWith('.sql'))
  .map((name) => {
    const match = name.match(/^(\d+)_/);
    if (!match) throw new Error(`Migration sem versão numérica: ${name}`);
    const sourceVersion = match[1].length === 8 ? `${match[1]}000000` : match[1];
    const bootstrapOverrides = {
      '20260518_admin_user_jwt_fallback.sql': 20260516000001n,
      '20260518_lgpd_solicitacoes_titular.sql': 20260518000001n,
      '20260518_lgpd_retention_policy.sql': 20260518000002n,
      '20260526011410_musicas_institucionais.sql': 20260525999999n,
    };
    const version = bootstrapOverrides[name] ?? BigInt(sourceVersion);
    return { name, version };
  })
  .sort((a, b) => a.version < b.version ? -1 : a.version > b.version ? 1 : a.name.localeCompare(b.name));

await rm(localMigrations, { recursive: true, force: true });
await mkdir(localMigrations, { recursive: true });
const config = await readFile(path.join(root, 'supabase', 'config.toml'), 'utf8');
await writeFile(
  path.join(localSupabaseDir, 'config.toml'),
  `project_id = "geef-biblioteca-local"\n\n${config}`,
  'utf8',
);

const base = new Date('2026-12-20T00:00:00Z');
const mapping = [];

for (const [index, migration] of names.entries()) {
  const version = new Date(base.getTime() + index * 1000)
    .toISOString()
    .replace(/[-:TZ.]/g, '')
    .slice(0, 14);
  const destination = `${version}_${migration.name.replace(/^\d+_/, '')}`;
  await copyFile(path.join(sourceDir, migration.name), path.join(localMigrations, destination));
  mapping.push({ local_version: version, source_file: migration.name, local_file: destination });
}

await writeFile(
  path.join(localDir, 'migration-map.json'),
  `${JSON.stringify({ generated_at: new Date().toISOString(), migrations: mapping }, null, 2)}\n`,
  'utf8',
);

console.log(`Bootstrap local preparado: ${mapping.length} migrations em .local-geef/supabase/migrations`);
