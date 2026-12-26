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
  const appliedVersions = new Set();
  const pendingVersions = new Set();

  for (const item of manifest.local_files || []) {
    const version = versaoDoArquivo(item.file);
    if (version) {
      expected.add(version);
      if (item.state === 'pending') pendingVersions.add(version);
      else appliedVersions.add(version);
    }
    if (item.remote_version) expected.add(String(item.remote_version));
  }
  for (const checkpoint of manifest.remote_checkpoints || []) {
    if (checkpoint.version) expected.add(String(checkpoint.version));
  }

  const unexpectedRemote = [...remote].filter((version) => !expected.has(version)).sort();
  const missingApplied = [...appliedVersions].filter((version) => !remote.has(version)).sort();
  const pendingJaAplicadas = [...pendingVersions].filter((version) => remote.has(version)).sort();
  const unmappedRemote = (manifest.remote_checkpoints || [])
    .filter((item) => item.state === 'unmapped_remote' && remote.has(String(item.version)))
    .map((item) => String(item.version));

  return { unexpectedRemote, missingApplied, pendingJaAplicadas, unmappedRemote };
}
