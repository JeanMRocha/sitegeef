# QA — Reconciliação do manifesto de migrations (2026-12-26)

## Causa

A migration `20261225190000_publicacoes_escrita_editor.sql` (PR #32, já
mergeada) não podia ser aplicada pelo caminho gated: o manifesto estava
defasado em relação ao banco. Conferência somente-leitura em 26/12/2026
(main `1c2710e` × banco): 195 arquivos em `supabase/migrations/`, 186
migrations aplicadas (última `20261225180000`) e 186 entradas no manifesto.
A única migration de arquivo não aplicada é a `...190000`.

Divergências encontradas:

- 9 arquivos sem entrada no manifesto: `20261225110000`–`20261225180000`
  (aplicadas sem registro, inclusive a `...140000` que ligou o RLS de
  `publicacoes`) e a nova `...190000`.
- Estados defasados: as 10 `pending`, 136 `prepared_local` e 1
  `validated_local` já estavam aplicadas. A fila do `apply-migration.js`
  apontava para uma `pending` antiga já aplicada.
- `remote_checkpoints` descrevia o histórico de agosto/2026, que não existe
  mais: o histórico foi normalizado para os prefixos dos arquivos. O gate
  comparava o remoto somente com os 21 checkpoints e reprovaria o histórico
  atual com ~186 versões "não registradas".

## Mudança

- `supabase/MIGRATION_MANIFEST.json`: 9 entradas adicionadas
  (`...110000`–`...180000` como `applied_remote`; `...190000` como única
  `pending`); 147 estados defasados atualizados para `applied_remote`;
  `legacy_bundle` (29) mantido; 10 `remote_version` antigos e 21
  `remote_checkpoints` mantidos como aliases históricos. Total: 195
  entradas, 165 `applied_remote`, 29 `legacy_bundle`, 1 `pending`.
- `scripts/migration-gate-core.mjs` (novo): comparação do histórico remoto
  derivada dos arquivos registrados no manifesto; checkpoints e
  `remote_version` antigos são aliases aceitos, não exigidos. Versão remota
  desconhecida reprova; `pending` já presente no histórico gera aviso, não
  bloqueio; checkpoint `unmapped_remote` presente continua bloqueando.
- `scripts/migration-gate.mjs`: passa a usar o núcleo acima; demais
  validações inalteradas.
- `tests/migration-gate.test.ts` (novo): regressão do gate — manifesto
  reconciliado passa, aliases aceitos, versão desconhecida reprova,
  `pending` antiga aplicada só avisa, `unmapped_remote` bloqueia e o
  manifesto real tem 195 arquivos com uma única `pending`.
- `docs/SUPABASE_MIGRATION_SOURCE_OF_TRUTH.md`: auditoria de 26/12/2026
  registrada e exceção documentada aprovada por Jean para aplicar somente a
  `20261225190000` via MCP `apply_migration` (sem CLI linkada no ambiente de
  aplicação), gravando o `remote_version` retornado no manifesto em seguida.

Nenhuma migration é aplicada por esta PR; nenhum arquivo de migration muda.

## Teste

- `tests/migration-gate.test.ts` no CI (vitest), junto da suíte existente.
- Validação local do pacote: JSON do manifesto válido, contagens conferidas
  (195 entradas; única `pending` = `20261225190000...`), sintaxe dos scripts
  conferida com `node --check`.
- O gate completo (`npm run migration:gate`) exige CLI linkada e roda onde
  houver o link; não roda no CI nem no ambiente de preparação.

## Risco

Baixo e de processo, não de schema: nenhum SQL muda e nada é aplicado. O
diff do manifesto é grande (147 estados), mas cada estado foi conferido
versão a versão contra o banco em 26/12/2026. A correção do gate afrouxa
apenas a exigência de checkpoints antigos existirem no remoto; versão
remota sem arquivo/alias continua reprovando.

## Caminho de volta

Reverter o commit da PR restaura manifesto, gate e documento anteriores. Se
a exceção MCP já tiver sido usada, a migration `...190000` permanece aplicada
(é idempotente e aditiva); o fechamento do manifesto com o `remote_version`
deve ser mantido para não recriar a divergência.

## Sequência de aplicação e validação (após o merge)

1. Aplicar somente `20261225190000_publicacoes_escrita_editor.sql` via MCP
   `apply_migration`, com o SQL exato do arquivo da main (exceção aprovada).
2. Validar somente leitura: `list_migrations` com 187 aplicadas; policies de
   `publicacoes` com SELECT público/editor e INSERT/UPDATE/DELETE de editor
   com `pode_publicar`; grants mínimos.
3. Teste funcional: criar rascunho de teste como editor, editar, publicar,
   conferir em `/noticias` deslogado e excluir o teste.
4. Fechar o manifesto em PR/commit seguinte: `...190000` de `pending` para
   `applied_remote`, gravando o `remote_version` retornado pelo MCP.
5. Publicar a notícia dos 99 anos pelo fluxo validado.
