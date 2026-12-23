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
  mas parou no passo 34/45 (`db:local:test-opac-visibility`). O teste esperava
  uma obra visível para o filtro `QA OPAC`, mas a função retornou 24 linhas e
  total 29. Os comandos seguintes não rodaram.
- A execução direta de `npm run qa:local:library-module` parou antes das telas
  financeiras em `scripts/qa-biblioteca-module-smoke.mjs:380`: o Playwright não
  conseguiu decodificar a imagem de capa sintética da obra usada no catálogo.

Assim, a navegação foi compilada e revisada estaticamente, mas o smoke visual das
abas ainda não foi alcançado nesta execução. As falhas acima são prévias às
asserções financeiras adicionadas nesta etapa e precisam de uma rodada própria
de correção para a suíte integral prosseguir.
