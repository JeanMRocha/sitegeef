# QA — Tabelas do admin no celular (27/12/2026)

Pedido de Jean após a verificação mobile de 27/12/2026: as tabelas do
admin cortavam à direita sem sinal de que puxam para o lado, igual ao
menu antigo.

## Inventário (main `a4bbec4`, leitura pela API do GitHub)

- 242 páginas em `app/admin/`; **99 arquivos montam `.admin-table` à
  mão** (97 em `app/admin/` + 2 componentes de músicas). Não há
  componente de tabela compartilhado e **nenhuma tela usa
  `data-label`** — o rótulo por campo não existia em lugar nenhum.
- Famílias com tabela: Biblioteca 28 arquivos, Pessoas 8, Financeiro 8,
  Documentos 5, Governança 5, Reunião pública 5, Estudos 4, APSE 4,
  Atendimento 4, Evangelização 3, Livraria 3 e demais com 1–2.
- Em volta da tabela, cada tela inventou o seu wrapper:
  `.table-surface` (105 arquivos do admin), `.overflow-x-auto` (24),
  `.admin-table-wrapper` (só Mediunidade detalhe) e
  `.library-report-table-wrap` (2, relatórios da biblioteca, já com
  `role="region"` e dica de rolagem). Há tabela sem wrapper nenhum
  (ex.: Pessoas).
- Causa do corte: em `globals.css`, até 767px, **toda** tabela ganha
  `min-width: 38rem`; o wrapper rola com scrollbar oculta e sem
  degradê — nada indica que há mais colunas à direita.
- Ações de linha: `.admin-btn-small` em 41 arquivos do admin (alvo
  ~32px) e emoji de ação (ex.: ✏️) em 23. `.admin-icon-action` já tem
  46px onde é usado.

## Correção na base (sem reescrever as 99 telas)

- **Realçador único** `components/admin/admin-tabelas-mobile.tsx`,
  montado uma vez no layout do admin: lê o `thead` da própria tabela
  (fonte única do rótulo) e marca cada célula com `data-rotulo`.
  `MutationObserver` cobre tabela que nasce depois (filtro, aba,
  lista de cliente). Sem JS, nada é marcado e a tabela segue rolável
  como hoje — só ganha o sinal de rolagem do CSS.
- **Regra pura** `lib/admin-tabelas-mobile.ts` decide o modo:
  - **Cartão** (padrão): listagem operacional até 7 colunas. No
    celular cada linha vira cartão empilhado, campo com rótulo do
    cabeçalho, sem rolagem horizontal. Cabeçalho some da vista, não
    do leitor de tela.
  - **Rolagem sinalizada**: relatório/impressão
    (`.library-report-table-wrap`, `.library-report-print`), tabela
    com mais de 7 colunas, `colspan`/`rowspan`/tabela aninhada, ou
    marca explícita `data-tabela-mobile="rolagem"`. Fica tabela, com
    degradê na borda direita, scrollbar fina visível e primeira
    coluna fixa ao puxar.
- **Ação de linha com 44px** em qualquer modo (link e botão dentro de
  `td`), foco visível, `prefers-reduced-motion`.
- Desktop inalterado: o CSS mora em `max-width: 767px` (breakpoint do
  admin). Nenhum dado, ação ou permissão some; nenhuma tela muda.

## Cobertura

- **Alcança já**: todas as `.admin-table` do admin — cartão nas
  listagens (Biblioteca, Pessoas, Financeiro, Comunicação etc.),
  rolagem sinalizada nos relatórios (7 arquivos de
  relatório/impressão) e nas tabelas largas/complexas.
- **Fica para as fatias por família**: trocar o emoji de ação pelo
  ícone do registro único (`components/site-icons.tsx`) — a base não
  alcança isso sem reescrever o JSX de cada tela (41 arquivos com
  `.admin-btn-small`, 23 com ✏️); aqui o alvo sobe para 44px e o
  emoji continua legível. Também ficam: tabela sem `.admin-table`
  (se surgir), formulários/grades de campos e o CSS legado.

## Testes

`tests/admin-tabelas-mobile.test.ts`: decisão cartão × rolagem,
rótulo do cabeçalho (vazio só vira "Ação" na última coluna),
realçador único no layout com a correção de sessão da #54 preservada,
cartão sem rolagem horizontal, ação 44px com foco, rolagem com
degradê e primeira coluna fixa.

## Conferir no celular após merge + deploy

Biblioteca/Empréstimos e Pessoas em cartões com rótulo; ação
Devolver/Editar tocável; Relatório da biblioteca rolando com degradê
e primeira coluna fixa; tema escuro; lista longa (cartão é mais alto
que a linha — rolagem vertical maior é o preço de não cortar).
