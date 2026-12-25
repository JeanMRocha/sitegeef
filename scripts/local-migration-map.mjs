const INITIAL_VERSION = 20261220000000n;

export function resolveLocalMigrationMap(sourceFiles, storedEntries = []) {
  if (!Array.isArray(sourceFiles) || !Array.isArray(storedEntries)) {
    throw new Error('O mapa local de migrations precisa conter listas de arquivos e versões.');
  }
  if (new Set(sourceFiles).size !== sourceFiles.length) {
    throw new Error('Há nomes de migrations de origem repetidos.');
  }

  const sourceSet = new Set(sourceFiles);
  const bySource = new Map();
  const usedVersions = new Set();
  for (const entry of storedEntries) {
    if (!entry || typeof entry.source_file !== 'string' || !/^\d{14}$/.test(entry.local_version)) {
      throw new Error('Entrada inválida no mapa local de migrations.');
    }
    if (!sourceSet.has(entry.source_file)) {
      throw new Error(`Migration mapeada não existe mais no diretório: ${entry.source_file}`);
    }
    if (bySource.has(entry.source_file) || usedVersions.has(entry.local_version)) {
      throw new Error('O mapa local de migrations contém arquivo ou versão repetidos.');
    }
    bySource.set(entry.source_file, { source_file: entry.source_file, local_version: entry.local_version });
    usedVersions.add(entry.local_version);
  }

  let nextVersion = storedEntries.length
    ? BigInt([...usedVersions].sort().at(-1)) + 1n
    : INITIAL_VERSION;
  for (const sourceFile of sourceFiles) {
    if (bySource.has(sourceFile)) continue;
    const localVersion = nextVersion.toString().padStart(14, '0');
    bySource.set(sourceFile, { source_file: sourceFile, local_version: localVersion });
    nextVersion += 1n;
  }

  return [...bySource.values()].sort((left, right) => left.local_version.localeCompare(right.local_version));
}
