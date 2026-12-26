# Fonte da verdade de migrations Supabase GEEF

## Escopo

O único projeto remoto autorizado é o GEEF:

- project ref: `nycgpokqlmrfzegjlrwa`
- servidor MCP: `supabase-geef`
- diretório local: `supabase/migrations/`
- manifesto versionado: `supabase/MIGRATION_MANIFEST.json`

O manifesto registra todos os arquivos locais, checkpoints remotos conhecidos,
aliases históricos e anomalias que precisam de reconciliação.

## Gate obrigatório

Antes de qualquer escrita, execute:

```powershell
npm run migration:gate
```

O gate valida:

- project ref e diretório canônicos;
- cobertura do manifesto sobre os arquivos locais;
- nomes com versão numérica;
- versões locais duplicadas;
- sintaxe básica do `.env`;
- configuração aceita pela Supabase CLI;
- leitura real do histórico remoto via `supabase migration list --linked`;
- versões remotas sem arquivo ou alias registrado, e checkpoints remotos
  sem fonte local. As versões remotas esperadas são derivadas dos arquivos
  do manifesto; `remote_checkpoints` e `remote_version` antigos são aliases
  históricos aceitos, não lista exaustiva (ver auditoria de 2026-12-26).

Se houver falha, nenhuma aplicação deve ser feita. O comando existente
`npm run apply-migration -- <arquivo.sql>` executa o mesmo gate antes de abrir
qualquer conexão ou chamar a API.

## Fluxo aprovado

1. Atualizar ou revisar o manifesto.
2. Rodar `npm run migration:gate`.
3. Confirmar que a migration selecionada está em `state: "pending"`.
4. Aplicar uma única migration pelo comando gated.
5. Rodar novamente `npm run db:status` e `npm run migration:gate`.
6. Validar schema, RLS e fluxo funcional.
7. Criar um commit lógico da etapa.

Não usar `supabase db push`, `supabase migration repair` ou SQL Editor para
contornar o gate. Em especial, `migration repair` não deve ser usado para
resolver divergência sem uma reconciliação manual documentada.

## Auditoria remota de 2026-08-05

A leitura foi feita com a CLI linkada e confirmada por consulta somente leitura
ao projeto correto. O histórico remoto retornou estes checkpoints:

```text
20260527024607  -> 20260526_musica_versoes.sql
20260527024618  -> 20260527_musica_media.sql
20260527031129  -> 20260527030702_musica_creditos_unificados.sql
20260527031336  -> cleanup_musica_creditos_testes (sem SQL local)
20260801142100  -> 20260801020000_calendario_publico.sql
20260802033054  -> 20260802010000_reuniao_publica_avisos.sql
20260803001952  -> 20260802010000_musica_passes.sql
20260803005230  -> 20260802020000_musica_passes_ordem_unica.sql
20260803032928  -> 20260803010000_pessoas_allowlist.sql
20260804011252  -> 20260803020000_pessoas_allowlist_email_required.sql
20260804011253  -> 20260803030000_seed_pessoas_allowlist_admins.sql
```

O checkpoint `cleanup_musica_creditos_testes` é mantido como histórico remoto
documentado; seu SQL original não está disponível neste checkout e não deve ser
recriado por suposição.

A consulta de schema também encontrou uma divergência funcional: `pessoas` e
`pessoas_allowlist` existem remotamente, mas `pessoa_vinculos` e o tipo
`tipo_vinculo` não existem. A correção aditiva está em
`20260805020000_reconcile_pessoa_vinculos.sql`. A migration de disponibilidade
foi aplicada via Management API e registrada remotamente como
`20260806001407`.

A correção de `pessoa_vinculos` foi aplicada e registrada como
`20260806001500`. A leitura remota confirmou a tabela, o tipo
`public.tipo_vinculo` com os 15 valores esperados e as quatro policies RLS de
leitura, inserção, atualização e exclusão.

A autorização idempotente para a conta de testes visuais
`teste@geef.local` foi aplicada e registrada como `20260806003821`, a partir
de `20260805030000_seed_visual_admin_allowlist.sql`. A migration cria ou
reativa somente a entrada da allowlist; não cria uma conta Auth, senha ou
perfil administrativo.

Também existem quatro grupos de arquivos locais com versões duplicadas
históricas:

```text
20260515: auth_profiles, geef_erp, rls_sensitive_modules
20260518: admin_user_jwt_fallback, debug_rls_usuarios, lgpd_modulo,
          lgpd_retention_policy, lgpd_solicitacoes_titular
20260527: musica_autores_normalizacao, musica_media
20260802010000: musica_passes, reuniao_publica_avisos
```

O último grupo, por exemplo, contém dois arquivos:

```text
20260802010000_musica_passes.sql
20260802010000_reuniao_publica_avisos.sql
```

As duplicidades são documentadas como bundles históricos e não podem ser
renomeadas cegamente. Migrations novas devem usar timestamps únicos.

## Reconciliação necessária

Para cada checkpoint remoto sem SQL local, a equipe deve manter a evidência no
manifesto e não inventar um arquivo. Para a versão duplicada, deve-se escolher
um timestamp único apenas para migrations novas, sem renomear cegamente um
arquivo já aplicado no remoto.

Depois da reconciliação, atualizar este documento e o manifesto no mesmo
commit da etapa. Só então o gate poderá liberar a aplicação de novas migrations.

## Auditoria e reconciliação de 2026-12-26

Leitura somente-leitura do banco (186 migrations aplicadas, última
`20261225180000`) comparada com os arquivos da main: 195 arquivos em
`supabase/migrations/` (187 versões únicas; 4 versões duplicadas históricas
documentadas), 186 aplicadas e **uma única migration de arquivo ainda não
aplicada**: `20261225190000_publicacoes_escrita_editor.sql` (PR #32). Nenhuma
versão aplicada está sem arquivo.

O histórico remoto foi normalizado em algum momento após a auditoria de
2026-08-05: hoje as versões aplicadas são exatamente os prefixos dos arquivos
locais, e nenhum dos 21 checkpoints de agosto consta no histórico atual. Os
checkpoints e os 10 `remote_version` antigos foram mantidos no manifesto como
aliases históricos documentados; o gate (`scripts/migration-gate.mjs`, núcleo
em `scripts/migration-gate-core.mjs`) passou a derivar as versões remotas
esperadas dos arquivos registrados, em vez de comparar somente com os
checkpoints — que reprovariam o histórico atual mesmo com o manifesto de
arquivos correto.

Na mesma reconciliação, as 9 entradas faltantes foram registradas
(`20261225110000`–`20261225180000` como `applied_remote`, já aplicadas sem
registro; `20261225190000` como única `pending`) e os estados defasados
(10 `pending`, 136 `prepared_local`, 1 `validated_local`, todos conferidos
aplicados) passaram a `applied_remote`. `legacy_bundle` (29) permanece como
designação histórica.

### Exceção documentada aprovada para a `20261225190000`

Jean aprovou em 26/12/2026 aplicar **somente**
`20261225190000_publicacoes_escrita_editor.sql` via MCP `apply_migration`,
porque o ambiente de aplicação não tem a Supabase CLI linkada que o gate
exige (`supabase migration list --linked`). A exceção vale para essa
migration, com o SQL exato do arquivo da main, depois do merge desta
reconciliação. Como o MCP registra a migration com versão gerada no momento
da aplicação (não `20261225190000`), o `remote_version` retornado deve ser
gravado na entrada do manifesto em commit/PR seguinte, junto com a mudança de
`pending` para `applied_remote`, após validar policies e o fluxo de
publicação. Fora essa exceção, o fluxo gated continua sendo a regra; nada de
`db push` ou `migration repair`.
