# QA — Importação CSV de associados

## Escopo

Validar a importação de associados compatível com o intercâmbio Membership do
SLiMS, mantendo o cadastro de Pessoas como módulo independente. O fluxo não
cria nem atualiza pessoas; cada linha usa somente o e-mail para resolver uma
pessoa GEEF ativa e única.

## Formatos de entrada

```csv
member_email,register_date,expire_date,is_pending
qa@example.org,2026-01-01,2026-12-31,1
```

Também são aceitos os nomes GEEF `email,inicio_em,fim_em`. Datas usam
`AAAA-MM-DD`. A coluna `is_pending` do SLiMS aceita `0` ou `1`; `1` cria uma
associação suspensa, sem elegibilidade para circulação. O arquivo UTF-8 deve
ter até 2 MB e de 1 a 500 linhas de dados.

## Cobertura automatizada

- `tests/biblioteca-association-import.test.ts`: cabeçalhos SLiMS e GEEF,
  mapeamento de `is_pending`, validação de e-mail, datas, duplicidade e volume.
- `tests/biblioteca-association-import-route.test.ts`: RBAC antes do acesso ao
  banco, prévia sem escrita, aplicação com revalidação e CSV inválido.
- `tests/sql/biblioteca-importar-associacoes.sql`: correspondência única,
  ausência, ambiguidade, pessoa inativa, associação já ativa, prévia sem
  escrita, importação suspensa, idempotência de estado, carteirinha, evento de
  auditoria e bloqueio de anon e do perfil Livraria.
- `npm run qa:local:library-module`: fluxo de interface autenticado até a
  prévia de uma pessoa inexistente; confirma que a linha não habilita gravação
  e que o e-mail consultado não é exibido; uma resposta controlada valida o
  rótulo visual de `is_pending=1`. A varredura também exige 403 na API de
  importação para sessão anônima.

## Execução local

Com o banco de QA GEEF no Docker já preparado e importado:

```powershell
npm run db:local:prepare
npx supabase migration up --local --workdir .local-geef
npm run db:local:test-associacao-import
npx vitest run tests/biblioteca-association-import.test.ts tests/biblioteca-association-import-route.test.ts
npm run type-check
```

O teste SQL é transacional e reverte as fixtures. Os testes não consultam o
Supabase remoto. A migration não deve ser aplicada remotamente sem o gate
operacional isolado `supabase-geef` e autorização específica.

## Roteiro manual

1. Entre como operador da Biblioteca e abra **Administração → Biblioteca →
   Associados → Importar CSV**.
2. Envie um CSV de QA com uma pessoa ativa existente, um e-mail ausente e uma
   linha já associada. Execute **Validar e mostrar prévia** e confirme que não
   há alteração no cadastro nem associação nova.
3. Selecione um tipo ativo e aplique a importação. Confirme a associação, o
   código de carteirinha GEEF e o evento `criada` no histórico.
4. Reenvie o mesmo arquivo. A vigência já criada deve aparecer como existente,
   sem segunda associação.
5. Confirme que uma conta sem operação da Biblioteca recebe 403 e que nenhum
   e-mail aparece na resposta da prévia.

## Evidência

Registrar o commit testado, saída dos comandos, perfil de QA usado e o resultado
do roteiro manual. Teste local não comprova aplicação no Supabase remoto.
