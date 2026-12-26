# QA — Menu de ícones único em todas as telas (fatia 1: Home + Quem Somos)

Data: 26/12/2026. Base: `main` em `89eead1` (PRs #41/#42 no ar).

## Decisão que originou

Jean, com prints do celular em 26/12/2026: na Home o menu são ícones em
duas linhas (cápsula de vidro + rótulo: A Casa, Atividades, Reunião,
Biblioteca, Participe) dentro do herói, abaixo da frase; em Quem Somos o
menu virava abas de palavras flutuantes (Início, Quem somos,
Credibilidade, Estatuto, Marcos...), padrão diferente, rejeitado.
Decisão: **o padrão visual do menu é o mesmo em todas as telas**; nas
demais telas o menu pode subir, pois não terão frase/subtítulo.
Confirmação no mesmo dia: "Sim, devem todas ter a mesma base" — a base
única nasce pensada para todas as telas, aplicada em fatias revisáveis.
Decisão complementar no mesmo dia: a parte de navegação "Início / Quem
somos" (breadcrumb) não precisa ser adicionada/mantida nas telas
migradas, pois o menu de ícones é a navegação e o título é a
identificação da página.

## O que muda nesta fatia

- `components/hero-icon-nav.tsx` vira `components/menu-icones.tsx`
  (`MenuIcones`, prop `posicao: "hero" | "topo"`). Sem cópia nem variante:
  itens/ícones/rotas continuam vindo só de `lib/public-nav.ts`.
- `lib/menu-icones.ts` é a fonte única das rotas migradas
  (`ROTAS_MENU_ICONES = ["/", "/quem-somos"]`). O cabeçalho lê daqui e
  **não renderiza abas de palavras** nessas rotas; a barra flutuante da
  #42 foi removida do CSS.
- Home: mesmo lugar, mesmo desenho (só troca o componente). Grupo da rota
  acende quando houver (na Home, nenhum); foco agora tem anel visível
  (antes `outline: none`, defeito apontado no padrão de identidade).
- Quem Somos: mesmo menu de ícones, `posicao="topo"` (logo abaixo do
  cabeçalho sobre a foto, onde ficavam as abas de palavras), via
  `PublicHero menuIcones` ligado em `ContentPageView` pela lista de rotas.
  Herói ganha a altura do herói da Home no celular para não sobrepor
  menu/título/resumo.
- Breadcrumb removido nas telas migradas: `ContentPageView` só passa
  `breadcrumb` ao `PublicHero` quando `rotaExibeBreadcrumb(rota)` (fonte
  única em `lib/menu-icones.ts`); e o `PublicHero` não renderiza
  breadcrumb quando `menuIcones` está ligado (trava no contrato, para
  nenhuma fatia futura reintroduzir). Telas não migradas mantêm o
  breadcrumb como hoje. A Home já não tinha breadcrumb.
- Subpáginas (Credibilidade, Estatuto, Marca): pelo **popover do grupo**
  ao tocar em "A Casa" — o mesmo mecanismo que já existia na Home, com
  ícone + rótulo por subpágina e `aria-current="page"` na atual.
  Alternativa descartada: segunda fileira discreta de palavras — recria o
  padrão rejeitado e consome altura em toda tela.
- Desktop (≥720px): inalterado nas duas telas — o menu de ícones é mobile
  e o cabeçalho de palavras com dropdown já é igual nas duas. Mostrar os
  dois no desktop duplicaria navegação.
- CSS do menu saiu de `styles/globals.css` para `styles/menu-icones.css`
  (importado no layout), sem mudança visual na Home; alvos do popover
  ≥44px; `prefers-reduced-motion` sem animação/transição.

## Base para todas as telas (sem variante por tela)

Migrar uma tela = adicionar a rota em `ROTAS_MENU_ICONES` (e, quando ela
ganhar o cabeçalho sobre a foto, em `ROTAS_CABECALHO_SOBRE_FOTO`) +
montar `<MenuIcones>` no herói dela. Com isso ela perde, pela mesma
lista, as abas de palavras e o breadcrumb. Ordem das fatias:

1. Home + Quem Somos (esta PR).
2. Públicas com foto (1a: notícias, reunião pública, contato,
   institucional, livros; 1b: restante) — conferir foto/contraste por tela.
3. Públicas sem foto: mesmo menu; cabeçalho nasce com fundo.
4. Minha Área/perfil: mesmo menu, resolvendo o mobile (E3) na origem.
5. Admin: mesma base de ícones/estado ativo no shell, sem foto.
   Músicas de palco e login são superfícies especiais: só entram com
   desenho aprovado, reusando esta base — nunca uma cópia.

## Testes

- `tests/menu-icones.test.ts` (novo): fatia atual, itens da fonte única,
  subpáginas de A Casa no popover, grupo ativo pela rota, sem abas de
  palavras e sem breadcrumb nas migradas (presente nas demais),
  componente antigo inexistente, contrato visual
  (44px, vidro, foco, movimento reduzido, desktop).
- `tests/site-header-overlay.test.ts`: caso da barra flutuante atualizado
  para a remoção das abas de palavras.
- Gates a rodar na PR: `npm test`, `npm run type-check`, `npm run lint`,
  `npm run lint:design-system`. Merge só com CI verde do sha exato.

## Validação visual (obrigatória antes de replicar)

Sem emulação mobile neste ambiente e sem preview automático: validar no
celular de Jean após merge + deploy do Coolify, comparando com os prints
de 26/12/2026. Conferir: Home igual ao print; Quem Somos com ícones no
topo, "A Casa" aceso e sem "Início / Quem somos" sobre o título; toque
em A Casa abre Credibilidade/Estatuto/Marca;
rolagem e tema escuro; nada sobreposto. Desktop: Home e Quem Somos
inalterados. Se o menu no topo cobrir rosto/assunto da foto, ajustar
ponto focal ou respiro — não criar variante.

## Riscos

- Posição absoluta do menu no topo sobre foto diferente da fachada
  (fatias seguintes): conferir contraste/ponto focal por tela.
- Herói mais alto no celular em Quem Somos empurra as cenas para baixo:
  é o preço de não sobrepor; validar na primeira dobra.
- Um toque a mais para subpágina (abrir popover) em troca de um padrão
  só — decisão pendente de Jean registrada no resumo da PR.
