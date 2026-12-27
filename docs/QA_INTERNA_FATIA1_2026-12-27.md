# QA — Interna fatia 1: overflow + sessão única (27/12/2026)

Prints de Jean em 27/12/2026 às 12h53, já com as PRs do dia no
ar. Base: main `fa79bef`; base final é a main pós-#60
(logo/favicon), sem arquivo em comum com esta fatia.

## 1. Minha Área quebrada (herói deslocado, rolagem horizontal)

Causa: `.area-page` é grade sem `grid-template-columns` no
globals.css; a coluna implícita era dimensionada pela faixa de
cápsulas sem quebra (~700px), esticando a página, cortando
Nome/Email e deslocando o herói `100vw` para a direita.

Correção na base (`styles/area-interna.css`, só sob
`.area-page--base`/`.profile-page--base`): coluna única
`minmax(0, 1fr)`, itens com `min-width: 0` e `max-width: 100%`.
A faixa de cápsulas rola dentro dela mesma. Vale para Minha
Área, Perfil e leitor, que reusam a base. Herói volta a
encostar no topo, sem rolagem horizontal.

## 2. Admin pede login de novo já logado

A #54 estava no ar e o print não tinha aviso de sessão
expirada — não era o middleware. Caminhos que escapavam da
classificação: o `AdminModuleGate` (~40 telas) chamava
`getUserPermissions()`, com um segundo `getUser()` sem timeout
nem classificação; qualquer falha virava redirect ao login.
E 401 com cookie de sessão presente caía em "sem-sessão".

Correção, sem mudar nenhuma permissão:

- **Sessão única por requisição**
  (`lib/auth/sessao-requisicao.ts`, novo): uma confirmação só,
  deduplicada com `cache()` do React, timeout de 4,5s, uma nova
  tentativa em falha transitória e log de servidor estruturado
  (nome/status/código do erro, sem PII) para fechar a causa.
- **Layout, gate e permissões leem da mesma fonte.**
  `getUserPermissions()` mantém a assinatura e o resultado;
  `getUserPermissionsComSessao()` expõe também a classificação
  para o gate distinguir transitório de sem-sessão.
- **Classificação** (`lib/auth/sessao-admin.ts`): 401/sessão
  ausente **com cookie de sessão** é corrida de refresh →
  transitório (tentar de novo). Sem cookie, continua login.
- **Tela única** (`components/admin/sessao-transitoria.tsx`):
  "Não foi possível confirmar sua sessão — você continua
  logado", Tentar de novo como ação principal e Entrar
  novamente como saída secundária.

## Testes

- `tests/sessao-admin.test.ts`: classificação com/sem cookie,
  layout/gate/permissões na fonte única, log sem PII.
- `tests/interna-fatia1.test.ts` (novo): coluna que encolhe,
  faixa contida, só o resolvedor chama `getUser()`, gate sem
  mudança de permissão.
- `tests/admin-tabelas-mobile.test.ts`: expectativa do layout
  atualizada para `resolverSessaoAdmin` (mesma garantia da #54).

## Conferir no celular após merge+deploy

Minha Área sem deslocamento e sem rolagem horizontal; entrar
no admin logado sem pedir login; se a confirmação falhar,
tela de tentar de novo em vez de login.
