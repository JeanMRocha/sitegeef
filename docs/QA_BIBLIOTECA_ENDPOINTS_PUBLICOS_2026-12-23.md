# QA local — limites dos endpoints públicos da Biblioteca

**Data:** 23/12/2026
**Escopo:** feeds RSS e OAI-PMH, consulta de obras e volume das respostas.

## Evidência

- `npx vitest run tests/biblioteca-public-copy-count.test.ts tests/biblioteca-public-metadata.test.ts tests/biblioteca-public-sort.test.ts tests/biblioteca-slims-p2p-client.test.ts tests/biblioteca-slims-p2p.test.ts tests/biblioteca-oai-pmh.test.ts tests/biblioteca-oai-pmh-route.test.ts tests/biblioteca-rss-route.test.ts` — 8 arquivos aprovados, 44 testes aprovados.
- O RSS limita a lista a 50 itens; os campos são cortados e assuntos são limitados a 20 por obra.
- O OAI-PMH pagina `ListRecords`/`ListIdentifiers` no PostgreSQL, evita carga catalográfica em `Identify` e `ListSets`, rejeita argumentos inválidos antes de consultar dados e recusa XML acima de 5 MB.
- `GetRecord` consulta diretamente o UUID validado do identificador OAI; host de repositório diferente não aciona consulta de dados.
- `tests/biblioteca-digital-access-route.test.ts` confirma autorização por tipo/vigência e bloqueio da 21ª emissão de URL assinada no mesmo minuto, com HTTP 429, `Retry-After` e `no-store`.
- `npx tsc --noEmit` — aprovado.
- `npm run db:local:test-signed-url-rate-limit` — teste SQL e 32 chamadas
  PostgreSQL simultâneas aprovados: 20 permitidas e 12 bloqueadas.
- `npx vitest run tests/biblioteca-digital-access-route.test.ts` — 5 testes
  aprovados, incluindo limite, hash da chave anônima e falha fechada.
- `npm run type-check` — aprovado.
- O limite de 20 emissões usa RPC transacional PostgreSQL e armazena somente o
  SHA-256 da chave anônima do cliente.
- O endpoint de download valida a estrutura UUID antes de iniciar o limitador;
  identificadores malformados retornam 404 com `no-store`/`nosniff` e não
  consomem uma das 20 emissões permitidas.
- Falha de conexão ou resposta inválida do limitador impede a consulta do
  documento e a emissão da URL assinada, com HTTP 503 e `no-store`.
- RSS e OAI-PMH formam links com `NEXT_PUBLIC_SITE_URL` HTTPS em produção; host
  de requisição forjado não altera `baseURL`, identificadores nem links RSS.
  Sem configuração, produção responde 503; desenvolvimento usa
  `http://localhost:3500`. Os testes de origem institucional estão em
  `tests/biblioteca-oai-pmh-route.test.ts`,
  `tests/biblioteca-oai-pmh.test.ts` e `tests/biblioteca-rss-route.test.ts`.

## Limites conhecidos

- A auditoria de saídas e scraping ainda precisa cobrir outros módulos e rotas além da Biblioteca.
- A migration e a RPC do limitador foram adicionadas ao checkout; ativação no
  Supabase de produção permanece pendente e não foi executada.

## Identify OAI-PMH sem carregar o catálogo inteiro

`Identify` agora consulta somente a obra ativa mais antiga do harvest, com UUID e
`atualizado_em`, e cacheia o resultado por até 60 segundos. O teste de rota
confirma que não chama a carga completa do catálogo; testes do repository
confirmam filtro de atividade, uma linha de saída, ordenação pelo datestamp
e falha fechada quando o banco responde erro. Os testes OAI direcionados
passaram com **29 casos**, incluindo a recusa de argumentos inválidos antes da
consulta de metadados. O endpoint local retornou HTTP 200, `earliestDatestamp`
e identificador de exemplo contra o Supabase Docker. A suíte geral e o
type-check passaram com **852 testes em 85 arquivos** na validação mais recente.

## Paginação OAI-PMH no PostgreSQL

`ListRecords` e `ListIdentifiers` agora pedem ao PostgreSQL uma página de até
100 UUIDs e a contagem total, com filtros inclusivos de `from`/`until` e obras
ativas, inclusive as ocultas da navegação OPAC. A aplicação carrega metadados
apenas para esses UUIDs; o token assinado preserva a posição e os filtros da
coleta. Token inválido ou
alteração concorrente que deixe a página incompleta falha sem iniciar um loop
de retomada.

- `npm run db:local:test-oai-pagination` — aprovado no PostgreSQL Docker local;
  confirmou paginação, total, datas, inclusão de obra ativa oculta no OPAC e
  execução somente por `service_role`.
- `npx vitest run tests/biblioteca-oai-pmh.test.ts tests/biblioteca-oai-pmh-route.test.ts`
  — 26 testes aprovados, incluindo retomada, filtros e recusa de token inválido
  antes da consulta.
- `npm run type-check` — aprovado.
- `npm test` — aprovado com 852 testes em 85 arquivos.
- Chamada `ListIdentifiers` contra o runtime local e Supabase Docker — HTTP 200,
  31 cabeçalhos e total 31; sem cursor porque o catálogo local tem menos de 100
  obras elegíveis nessa consulta.
- A migration `20261225080000_biblioteca_oai_paginacao.sql` foi aplicada apenas
  ao PostgreSQL Docker local para validação. Nenhuma migration remota foi
  executada.
- `npm run qa:local:library-suite` — **47/47 comandos aprovados** no runtime de
  produção local (porta 3521), com PostgreSQL Docker; incluiu SQL/RLS,
  concorrência, 852 testes em 85 arquivos, type-check, RBAC, abas, smoke
  autenticado do módulo (57 grupos), consulta-only e relatórios em volume. A
  suíte não resetou/importou o banco nem acessou Supabase remoto.

## Ficha bibliográfica MODS XML

O detalhe público oferece `/api/biblioteca/mods/<id>` e um link para baixar a
ficha em MODS 3.8. O crosswalk publica somente metadados bibliográficos de obras
ativas e visíveis no OPAC; IDs inválidas, obras ocultas e registros inexistentes
retornam 404. A resposta limita campos, assuntos, identificadores e tamanho, e
não inclui exemplares nem anexos digitais.

- `npx vitest run tests/biblioteca-mods-xml.test.ts tests/biblioteca-mods-route.test.ts`
  — 7 testes aprovados de XML, crosswalk, escape, minimização, limites, erros e
  cabeçalhos.
- `npm run qa:local:library-suite` — 47/47 comandos aprovados; o smoke da
  Biblioteca percorreu 57 grupos e confirmou MODS para obra visível e 404 para
  obra oculta.
- Nenhuma migration ou alteração remota foi necessária.

### Autores e papéis normalizados

- A consulta da ficha MODS carrega as relações ativas de `catalogo_livro_autores`
  e `catalogo_autores`, ordena por `ordem` e limita a 50 nomes. Autores inativos
  são omitidos; se não houver relação ativa, usa o autor principal legado.
- O XML preserva os papéis autor, tradutor, editor, organizador e ilustrador
  como `roleTerm` textuais com autoridade `marcrelator`, seguindo a orientação
  da [Library of Congress para `name` e `role`](https://www.loc.gov/standards/mods/v3/name.html).
- `npx vitest run tests/biblioteca-mods-xml.test.ts tests/biblioteca-public-mods-query.test.ts`
  — 5 testes aprovados, incluindo ordenação, exclusão de autoridade inativa,
  ID inválida sem consulta ao banco, papéis e limites de saída.
- `npm run type-check` — aprovado; ESLint direcionado — sem erros, com 10
  avisos `no-explicit-any` preexistentes em `public-biblioteca.ts`.
- O smoke autenticado da ficha MODS completa não foi concluído nesta rodada;
  este resultado não altera a evidência histórica anterior de OPAC/MODS.
