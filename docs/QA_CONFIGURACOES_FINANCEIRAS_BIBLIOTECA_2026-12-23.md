# QA — abas de configuração financeira da Biblioteca

## Alteração

- A navegação financeira ganhou abas acessíveis entre Biblioteca e Livraria.
- A aba atual recebe `aria-current="page"`.
- As telas mostram o estado da configuração de receita de multas, despesa de
  aquisições e receita de vendas, sem preencher valores institucionais.
- A gravação continua restrita ao perfil com acesso ao Financeiro pelas actions
  e RPCs existentes.
- O smoke Playwright foi ampliado para validar a presença das abas e a aba ativa
  antes de salvar as fixtures sintéticas já usadas pelo teste.

## Verificações executadas

- `npm run type-check` — passou.
- ESLint nos três arquivos TypeScript alterados — passou.
- `node --check scripts/qa-biblioteca-module-smoke.mjs` — passou.
- `git diff --check` — passou.

## Bloqueios observados na QA integrada

- `npm run qa:local:library-suite` confirmou o Docker local e o servidor QA,
  inicialmente parou no passo 34/45 (`db:local:test-opac-visibility`) porque
  o filtro genérico `QA OPAC` colidiu com fixtures persistidas de outra rodada.
  A fixture agora usa identificador por execução e o teste isolado passou.
- Na nova rodada, a suíte passou pelo teste de OPAC e parou no passo 37/45
  (`db:local:test-report-inventory`): inventários QA antigos da data corrente
  contaminavam o total esperado. A fixture agora usa data sintética distante e
  aleatória; o teste isolado passou. A suíte integral ainda precisa ser rodada
  novamente.
- A execução direta de `npm run qa:local:library-module` parou antes das telas
  financeiras em `scripts/qa-biblioteca-module-smoke.mjs:380`: o Playwright não
  conseguiu decodificar a imagem de capa sintética da obra usada no catálogo.

Assim, a navegação foi compilada e revisada estaticamente, mas o smoke visual das
abas ainda não foi alcançado. Os dois testes SQL de isolamento foram corrigidos
e passaram isoladamente; o bloqueio do smoke visual permanece antes das
asserções financeiras adicionadas nesta etapa.
