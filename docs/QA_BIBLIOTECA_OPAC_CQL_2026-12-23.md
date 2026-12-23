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

A gramática aceita as relações `=`, `any`, `all` e `exact`, incluindo os nomes
`cql.any`, `cql.all` e `cql.exact`. `any` combina as palavras com OR; `all`
combina com AND, sempre no mesmo índice e respeitando o limite global de oito
termos. `exact` compara o valor completo do campo, sem diferenciar maiúsculas e
minúsculas e ignorando espaços externos; `%` e `_` são tratados como caracteres
literais. A relação exata cobre os oito índices, incluindo assuntos e
identificadores catalográficos. Autores incluem autoridades de múltiplos
autores; o índice `isbn` ignora ISSN e outros identificadores.

O operador booleano `prox` aceita dois termos simples de uma palavra no mesmo
índice. A unidade suportada é `word`; a distância é a diferença de posição dos
tokens, com comparação `<`, `<=`, `=`, `>=`, `>` ou `<>` e limite de 0 a 20.
Sem modificadores, equivale a `prox/unit=word/distance<=1/unordered`. `ordered`
exige a sequência da consulta. Valores entre campos distintos, frases e outras
unidades ficam fora do dialeto GEEF. Modificadores de relação e atribuições de
prefixos de context set também seguem fora. `sortBy` aceita de uma a três
chaves distintas entre `title`/`dc.title`, `author`/`creator`/`dc.creator` e
`publisher`/`dc.publisher`. Cada chave aceita `sort.ascending` ou
`sort.descending`, ascendente por padrão. A ordem é executada no PostgreSQL
antes da paginação; valores vazios ficam no final e título/UUID resolvem
empates de forma estável.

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

`npx vitest run tests/public-catalog-cql.test.ts tests/biblioteca-public-cql-sort.test.ts tests/biblioteca-public-sort.test.ts` — 43 testes aprovados, incluindo CQL `exact`, `prox`, `sortBy` com três chaves e envio da AST à RPC. `npm test` — 78 arquivos e 776 testes aprovados; `npm run type-check` — aprovado.

O teste SQL insere dados sintéticos em uma transação revertida e cobre AND,
OR, NOT, correspondência exata de título e assunto (inclusive diferença de
caixa), autor alternativo, exclusão de ISSN no índice ISBN, exclusão de prefixo
parcial, sortBy por autor antes da paginação, validação de índice de ordenação,
proximidade ordered/unordered e distância, rejeição de modificador inválido,
ocultação pública, relação inválida e ACL. As migrations de `exact`, ordenação
múltipla e proximidade foram aplicadas ao PostgreSQL Docker local; não houve
acesso nem alteração ao Supabase remoto.

O CQL 1.2 define a busca sem índice nem relação como `cql.serverChoice = termo`
e operadores booleanos de mesma precedência, avaliados da esquerda para a
direita. O operador `prox` usa modificadores de distância e ordenação definidos
no contexto CQL ([especificação OASIS, seções 3.7 e apêndice B.4](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)).
