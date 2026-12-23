# QA — Busca booleana CQL do OPAC

O formulário público `/biblioteca/livros` aceita consulta CQL limitada a
`anywhere`, `title`, `author`, `publisher`, `subject`, `isbn`, `language` e
`series`. Aliases Dublin Core são aceitos para title, creator, publisher,
subject, language e series; `bath.isbn` e `cql.serverchoice` também são
reconhecidos. Campos explícitos usam `=`, frases com espaços ficam entre aspas
e a expressão aceita `AND`, `OR`, `NOT` binário e parênteses. Como na sintaxe
CQL, os operadores booleanos são avaliados da esquerda para a direita; use
parênteses para mudar a ordem. Um termo sem índice nem relação, como
`"doutrina espírita"`, usa `cql.serverChoice` com a relação `=` e pesquisa o
catálogo geral.

Quando o campo CQL está preenchido, ele substitui os filtros convencionais. A
entrada tem limite de 500 caracteres, oito termos, profundidade de cinco pares
de parênteses e 120 caracteres por valor. Campos e operadores não suportados
mostram mensagem de validação na própria página.

A gramática aceita as relações `=`, `any` e `all`, incluindo os nomes
`cql.any` e `cql.all`. `any` combina as palavras com OR; `all` combina com AND,
sempre no mesmo índice e respeitando o limite global de oito termos. A relação
`exact`, operadores de proximidade, modificadores de relação, definição de
prefixos de context set seguem fora do dialeto publicado pelo GEEF. `sortBy`
aceita somente `title`/`dc.title`, em ordem ascendente (padrão) ou
`sort.descending`; outros índices e ordenação por múltiplos campos não são
suportados.

A aplicação converte a consulta em uma AST tipada. A RPC do PostgreSQL valida
os nós, campos, valores, profundidade e tamanho do JSON; só `service_role` pode
executar as funções CQL. Os termos reutilizam a busca indexada do catálogo e a
paginação filtra obras ativas e visíveis no OPAC antes de retornar IDs e total.
Nenhuma linha ou metadado de obra oculta é devolvido pela rota pública.

## Verificação local

```powershell
npx vitest run tests/public-catalog-cql.test.ts
npm run db:local:test-opac-cql
npm run type-check
```

`npx vitest run tests/public-catalog-cql.test.ts tests/biblioteca-public-cql-sort.test.ts tests/biblioteca-public-sort.test.ts` — 26 testes aprovados,
incluindo `cql.serverChoice`, associação implícita, relações `any`/`all`,
`sortBy` e paginação global descendente. `npm test` — 78 arquivos e 759 testes
aprovados; `npm run type-check` — aprovado.

O teste SQL insere dados sintéticos em uma transação revertida e cobre AND,
OR, NOT, assunto, ocultação pública e ACL. A migration foi aplicada ao
PostgreSQL Docker local; não houve acesso nem alteração ao Supabase remoto.

O CQL 1.2 define a busca sem índice nem relação como `cql.serverChoice = termo`
e operadores booleanos de mesma precedência, avaliados da esquerda para a
direita ([especificação OASIS, seções 3.2, 3.3 e 3.7](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)).
