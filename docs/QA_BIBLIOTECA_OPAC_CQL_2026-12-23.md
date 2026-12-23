# QA — Busca booleana CQL do OPAC

O formulário público `/biblioteca/livros` aceita consulta CQL limitada a
`anywhere`, `title`, `author`, `publisher`, `subject`, `isbn`, `language`,
`series`, `edition`, `publication_year`, `classification`, `publication_place`
e `resource_type`. Aliases Dublin Core são aceitos para title, creator, publisher,
subject, language e series; `bath.isbn`, `cql.serverchoice` e o subset
Bibliographic documentado adiante também são reconhecidos. Campos explícitos
usam `=`, frases com espaços ficam entre aspas
e a expressão aceita `AND`, `OR`, `NOT` binário e parênteses. Como na sintaxe
CQL, os operadores booleanos são avaliados da esquerda para a direita; use
parênteses para mudar a ordem. Um termo sem índice nem relação, como
`"doutrina espírita"`, usa `cql.serverChoice` com a relação `=` e pesquisa o
catálogo geral.

Quando o campo CQL está preenchido, ele substitui os filtros convencionais. A
entrada tem limite de 500 caracteres, oito termos, profundidade de cinco pares
de parênteses e 120 caracteres por valor. Campos e operadores não suportados
mostram mensagem de validação na própria página.

Dentro de frases, a barra invertida escapa o caractere seguinte, inclusive
aspas, outra barra ou pontuação. Uma barra sem caractere seguinte é rejeitada.
Essa regra segue a definição de `quoted-string` na
[gramática CQL da OASIS](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html).

A gramática aceita as relações `=`, `==`, `=/string`, `any`, `all`, `adj` e
`exact`, incluindo os nomes `cql.any`, `cql.all`, `cql.adj` e `cql.exact`.
`any` combina as palavras com OR; `all` combina com AND, sempre no mesmo índice
e respeitando o limite global de oito termos. `exact` compara o valor completo do campo, sem diferenciar maiúsculas e
minúsculas e ignorando espaços externos; `%` e `_` são tratados como caracteres
literais. `==` e `=/string` usam a comparação integral de `exact`; a relação
exata cobre todos os índices disponíveis, incluindo assuntos, identificadores
catalográficos, edição, ano de publicação e classificação.
Autores incluem autoridades de múltiplos autores; o índice `isbn` ignora ISSN e outros identificadores.

`all/windowSize=N` e `cql.all/windowSize=N` aplicam um limite de proximidade a
duas ou mais palavras simples no mesmo índice. A janela inclui N posições do
campo: palavras nas posições 1 e 5 cabem em `windowSize=5`, mas não em
`windowSize=4`. O valor aceito vai de 1 a 20; frases com pontuação, menos de
duas palavras e outros modificadores de relação são rejeitados.

`adj` e `cql.adj` exigem que todas as palavras simples apareçam consecutivas,
na mesma ordem e no mesmo valor do índice. `title adj "lord of the flies"`
procura exatamente essa sequência de quatro palavras, sem aceitar palavras
intercaladas ou a mesma sequência invertida.

O operador booleano `prox` aceita dois termos simples de uma palavra no mesmo
índice. A unidade suportada é `word`; a distância é a diferença de posição dos
tokens, com comparação `<`, `<=`, `=`, `>=`, `>` ou `<>` e limite de 0 a 20.
Sem modificadores, equivale a `prox/unit=word/distance<=1/unordered`. `ordered`
exige a sequência da consulta. Valores entre campos distintos, frases e outras
unidades ficam fora do dialeto GEEF. Outros modificadores de relação e context
sets arbitrários e modificadores adicionais de relação seguem fora; a atribuição
de prefixos reconhece identificadores Dublin Core, Bath e Bibliographic
allowlisted. O subset Bib mapeia índices de título, nome e assunto aos campos
locais title, series, author e subject; `bib.edition`, `bib.dateIssued`,
`bib.classification` e `bib.originPlace` mapeiam para edição, ano, classificação
e local de publicação. `dc.type` mapeia para tipo de recurso. Esses campos são
pesquisáveis por igualdade parcial e comparação `exact`; o ano é comparado
como texto de quatro dígitos. `sortBy` aceita de
uma a três chaves distintas entre `title`/`dc.title`,
`author`/`creator`/`dc.creator`, `publisher`/`dc.publisher`,
`language`/`dc.language` e `series`/`dc.series`. Cada chave aceita
`sort.ascending` ou `sort.descending`, ascendente por padrão. A ordem é executada no PostgreSQL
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

Fluxo browser local: Playwright abriu `/biblioteca/livros` contra Next.js e
Supabase Docker locais. Uma obra sintética apareceu com `title adj` na ordem
pedida. Para `all/windowSize`, os mesmos termos retornaram na janela 3 e foram
excluídos na janela 2. `==` e `=/string` encontraram o título integral e
excluíram o prefixo parcial. A ajuda da consulta lista as
relações. As fixtures foram removidas; a
consulta de conferência retornou zero linhas.

`npx vitest run tests/public-catalog-cql.test.ts tests/biblioteca-public-cql-sort.test.ts` — 56 testes aprovados, incluindo CQL `=/string`, `==`, `adj`, `all/windowSize`, `exact`, `prox`, `sortBy` e envio da AST à RPC. `npm test` — 78 arquivos e 792 testes aprovados; `npm run type-check` — aprovado.

O teste SQL insere dados sintéticos em uma transação revertida e cobre AND,
OR, NOT, correspondência exata de título e assunto (inclusive diferença de
caixa), autor alternativo, exclusão de ISSN no índice ISBN, exclusão de prefixo
parcial, sortBy por autor antes da paginação, validação de índice de ordenação,
proximidade ordered/unordered e distância, rejeição de modificador inválido,
ocultação pública, relação inválida, janela de palavras de cinco posições e
rejeição de uma janela menor que a distância dos termos. A migration de
`all/windowSize` foi aplicada ao PostgreSQL Docker local; o teste foi executado
em transação revertida. A migration de `adj` também foi aplicada ao Docker e
validada com a sequência positiva e invertida. Não houve acesso nem alteração
ao Supabase remoto.

O CQL 1.2 define a busca sem índice nem relação como `cql.serverChoice = termo`
e operadores booleanos de mesma precedência, avaliados da esquerda para a
direita. O operador `prox` usa modificadores de distância e ordenação definidos
no contexto CQL ([especificação OASIS, seções 3.7 e apêndice B.4](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)).
O apêndice B.2 e a seção B.3 definem `all/windowSize` como contenção de todas
as palavras numa janela especificada ([especificação OASIS CQL 1.2](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)).
O apêndice B.2 define `adj` como correspondência dos termos adjacentes na ordem
da consulta ([especificação OASIS CQL 1.2](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)).
O CQL usa `==` para comparação de string integral; no GEEF, isso reutiliza a
relação `exact` ([especificação OASIS CQL 1.2](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)).

## Escape de caracteres em frases (23/12)

O parser agora remove a barra invertida antes de qualquer caractere dentro de
frase entre aspas, preservando o caractere literal seguinte. Aspas, barras e
pontuação escapadas têm cobertura unitária; uma barra invertida no fim da
consulta é rejeitada. `npx vitest run tests/public-catalog-cql.test.ts` passou
com **50 testes**, `npm run db:local:test-opac-cql` passou no PostgreSQL Docker
local e `npm run type-check` passou. Nenhuma migration foi necessária e o
Supabase remoto não foi acessado.

## Ordenação CQL por idioma e série (23/12)

`sortBy` inclui os índices `language`/`dc.language` e `series`/`dc.series`,
além de título, autor e editora. O PostgreSQL ordena os valores antes da
paginação global, conserva até três chaves distintas e mantém valores ausentes
no fim. O teste SQL confirma série crescente e idioma decrescente com obras
sintéticas; os testes Vitest cobrem aliases, direções e repetição de chave.

Após a migration `20261225070000_biblioteca_opac_cql_sort_language_series.sql`,
`npm run db:local:test-opac-cql` passou no Docker local e os testes direcionados
passaram com **60 casos**, incluindo o contrato entre a Server Action e a RPC.
A suíte completa concluiu **829 testes em 82 arquivos**, type-check, smoke autenticado, consulta-only e
QA de volume. O mapa de migrations local foi atualizado; nenhuma migration foi
aplicada ao Supabase remoto.

## Atribuições locais de context set (23/12)

O parser aceita atribuições CQL no início da consulta, por exemplo
`>bib="info:srw/cql-context-set/1/dc-v1.1" bib.title = Kardec`, e converte o
prefixo para os índices canônicos do catálogo. Também reconhece o context set
Bath em `bath.isbn`, o contexto padrão sem nome e aliases de
prefixo em `sortBy`. A allowlist de identificadores impede a consulta de
inventar índices ou namespaces não suportados. A AST resultante permanece
restrita à mesma RPC PostgreSQL e à visibilidade pública já validada.

Os testes direcionados de parser e integração de ordenação passaram com **69
casos**, `npm run db:local:test-opac-cql` passou no PostgreSQL Docker e a suíte
completa concluiu **838 testes em 82 arquivos**; `npm run type-check` passou.
Nenhuma migration foi necessária, e o Supabase remoto não foi acessado.

### Índices bibliográficos do context set Bib

O parser reconhece a URI oficial `info:srw/cql-context-set/1/bib-v1`. Para
manter a busca limitada ao catálogo local, índices Bib de títulos alternativos,
uniformes e traduzidos mapeiam para título; nomes pessoais, corporativos e de
conferência mapeiam para autor; assuntos específicos mapeiam para assunto; e
`titleSeries` mapeia para série; `edition`, `dateIssued` e `classification`
usam os respectivos campos editoriais do catálogo; `originPlace` consulta local
de publicação. `dc.type` consulta tipo de recurso. `genre` continua fora da
allowlist porque o catálogo não mantém um campo de gênero bibliográfico distinto.
Os nomes seguem o
[perfil bibliográfico CQL da Library of Congress](https://www.loc.gov/standards/sru/profiles/cql-bibliographic-profile.html).

`npx vitest run tests/public-catalog-cql.test.ts` cobre URI, prefixos, aliases
mapeados e recusa de campo fora da allowlist. As migrations
`20261225090000_biblioteca_opac_cql_campos_editoriais.sql` e
`20261225100000_biblioteca_opac_cql_tipo_local.sql` ampliam a RPC para os
campos locais allowlisted, preservando filtros de visibilidade e autorização.
Os testes SQL usam registros sintéticos em transação revertida para verificar
buscas parciais e exatas, operadores adj/`allWindow`/prox e os privilégios
existentes. Vitest cobre aliases Bib/DC mapeados e recusa de gênero não
modelado; as migrations foram aplicadas somente ao Docker local.

Na validação de 23/12, a suíte local integrada concluiu **47/47 comandos**,
com **860 testes em 86 arquivos**, type-check, smoke autenticado de 57 grupos,
smoke das cinco abas gerais e duas financeiras, consulta-only e relatório em
volume. A migration editorial foi aplicada ao container isolado
`supabase_db_geef-biblioteca-local`; nenhuma alteração foi feita no Supabase
remoto.

Uma extensão adicional mapeia `bib.originPlace` a local de publicação e
`dc.type`/`type` ao tipo de recurso. A migration
`20261225100000_biblioteca_opac_cql_tipo_local.sql` amplia a RPC; `bib.genre`
permanece rejeitada porque o catálogo GEEF não tem campo de gênero independente.
Os mesmos índices são
suportados por `=`, `exact`, `adj`, `all/windowSize` e `prox` nos valores locais;
nenhum nome de coluna vem da consulta do usuário.
`npm run db:local:test-opac-cql` passou no PostgreSQL Docker; os testes
direcionados do parser/ordenação passaram com **70 casos**, e
`npm run type-check` passou. O runtime QA atualizado também carregou a ajuda
pública do CQL; a migration não foi aplicada ao Supabase remoto.
