// Comparação do histórico remoto de migrations com o manifesto.
//
// O histórico remoto foi normalizado (auditoria de 26/12/2026): as versões
// aplicadas são os prefixos dos arquivos locais. Por isso as versões remotas
// esperadas são derivadas dos arquivos registrados no manifesto, e não de
// uma lista fixa de checkpoints — que voltaria a defasar a cada migration.
// `remote_checkpoints` e `remote_version` antigos permanecem como aliases
// históricos aceitos, sem serem exigidos na leitura remota.

function versaoDoArquivo(file) {
  const match = String(file).match(/^(\d+)_/);
  return match ? match[1] : null;
}

export function avaliarHistoricoRemoto(manifest, remoteVersions) {
  const remote = new Set(remoteVersions);
  const expected = new Set();
  const missingApplied = new Set();
  const pendingJaAplicadas = new Set();

  for (const item of manifest.local_files || []) {
    const version = versaoDoArquivo(item.file);
    const alias = item.remote_version ? String(item.remote_version) : null;
    if (alias) expected.add(alias);
    if (!version) continue;

    expected.add(version);
    const found = remote.has(version) || (alias !== null && remote.has(alias));
    if (item.state === 'pending') {
      if (found) pendingJaAplicadas.add(version);
    } else if (!found) {
      missingApplied.add(version);
    }
  }
  for (const checkpoint of manifest.remote_checkpoints || []) {
    if (checkpoint.version) expected.add(String(checkpoint.version));
  }

  const unexpectedRemote = [...remote].filter((version) => !expected.has(version)).sort();
  const unmappedRemote = (manifest.remote_checkpoints || [])
    .filter((item) => item.state === 'unmapped_remote' && remote.has(String(item.version)))
    .map((item) => String(item.version));

  return {
    unexpectedRemote,
    missingApplied: [...missingApplied].sort(),
    pendingJaAplicadas: [...pendingJaAplicadas].sort(),
    unmappedRemote,
  };
}
