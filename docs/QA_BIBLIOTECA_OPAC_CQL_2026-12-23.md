# QA — Busca booleana CQL do OPAC

O formulário público `/biblioteca/livros` aceita consulta CQL limitada a
`anywhere`, `title`, `author`, `publisher`, `subject`, `isbn`, `language` e
`series`. Aliases Dublin Core são aceitos para title, creator, publisher,
subject, language e series; `bath.isbn` e `cql.serverchoice` também são
reconhecidos. Cada termo usa `=`, frases com espaços ficam entre aspas e a
expressão aceita `AND`, `OR`, `NOT` binário e parênteses. `AND` tem precedência
sobre `OR`.

Quando o campo CQL está preenchido, ele substitui os filtros convencionais. A
entrada tem limite de 500 caracteres, oito termos, profundidade de cinco pares
de parênteses e 120 caracteres por valor. Campos e operadores não suportados
mostram mensagem de validação na própria página.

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

O teste SQL insere dados sintéticos em uma transação revertida e cobre AND,
OR, NOT, assunto, ocultação pública e ACL. A migration foi aplicada ao
PostgreSQL Docker local; não houve acesso nem alteração ao Supabase remoto.
