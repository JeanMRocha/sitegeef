import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveLocalMigrationMap } from './local-migration-map.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'supabase', 'migrations');
const localDir = path.join(root, '.local-geef');
const localSupabaseDir = path.join(localDir, 'supabase');
const localMigrations = path.join(localSupabaseDir, 'migrations');

const names = (await readdir(sourceDir))
  .filter((name) => name.endsWith('.sql'))
  .sort((left, right) => left.localeCompare(right));
for (const name of names) {
  if (!/^\d+_/.test(name)) throw new Error(`Migration sem versão numérica: ${name}`);
}

const mappingPath = path.join(root, 'supabase', 'LOCAL_MIGRATION_MAP.json');
const mappingFile = JSON.parse(await readFile(mappingPath, 'utf8'));
if (mappingFile.format_version !== 1 || !Array.isArray(mappingFile.migrations)) {
  throw new Error('Formato inválido em supabase/LOCAL_MIGRATION_MAP.json.');
}
const migrationMap = resolveLocalMigrationMap(names, mappingFile.migrations);
const knownSources = new Set(mappingFile.migrations.map(({ source_file }) => source_file));
if (migrationMap.some(({ source_file }) => !knownSources.has(source_file))) {
  mappingFile.migrations = migrationMap;
  await writeFile(mappingPath, `${JSON.stringify(mappingFile, null, 2)}\n`, 'utf8');
  console.log('O mapa versionado recebeu migrations novas no fim da sequência local. Revise e commit o mapa junto da migration.');
}

await rm(localMigrations, { recursive: true, force: true });
await mkdir(localMigrations, { recursive: true });
const config = await readFile(path.join(root, 'supabase', 'config.toml'), 'utf8');
await writeFile(
  path.join(localSupabaseDir, 'config.toml'),
  `project_id = "geef-biblioteca-local"\n\n${config}`,
  'utf8',
);

const mapping = [];

for (const migration of migrationMap) {
  const destination = `${migration.local_version}_${migration.source_file.replace(/^\d+_/, '')}`;
  await copyFile(path.join(sourceDir, migration.source_file), path.join(localMigrations, destination));
  mapping.push({ local_version: migration.local_version, source_file: migration.source_file, local_file: destination });
}

await writeFile(
  path.join(localDir, 'migration-map.json'),
  `${JSON.stringify({ generated_at: new Date().toISOString(), migrations: mapping }, null, 2)}\n`,
  'utf8',
);

console.log(`Bootstrap local preparado: ${mapping.length} migrations em .local-geef/supabase/migrations`);
