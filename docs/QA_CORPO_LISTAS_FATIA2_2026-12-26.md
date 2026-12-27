# QA — Corpo fatia 2: listas sobre foto (26/12/2026)

Pedido de Jean: aplicar no corpo das demais páginas os mesmos
efeitos sobre fotos de Quem Somos. Fatia 1 (#46) levou as cenas às
telas de conteúdo; esta fatia trata as listas próprias: Escalas,
Avisos e Notícias.

## Desenho (base única, sem variante por tela)

- Novo `components/lista-sobre-foto.tsx`: uma foto só — a da própria
  tela, pela fonte única `lib/hero-images.ts` (Escalas `salao`,
  Avisos `avisos`, Notícias `acao`) — fixa atrás da lista via
  `position: sticky`, com véu uva/videira e brilho das cenas
  `.story-scene`. Lista longa não estica a foto nem baixa imagem
  por item.
- Novo `styles/lista-sobre-foto.css` (padrão `story-cenas.css`,
  importado uma vez no layout): cartão de vidro claro bem opaco
  (0.88, blur 18px) para o contraste não depender da foto; sem
  cartão escuro alternado, porque lista é para escanear. Tema
  escuro com a versão escura do mesmo vidro.
- Entrada suave só CSS (`geef-fade-up`, atraso por `--i` limitado);
  conteúdo nasce visível sem JS; `prefers-reduced-motion` desliga.
- Acessibilidade: foto decorativa (`alt=""`, `aria-hidden`), link
  dentro do cartão com alvo ≥44px, foco visível
  (`.lista-cartao a:focus-visible`), grade de 1 coluna no celular.

## Por tela

- **Escalas** (`app/escalas/page.tsx`): os 20 estilos inline saíram;
  mês/reunião/linhas viraram classes da base (`.escala-*`). No
  celular a linha empilha (função, nome, detalhe) em vez de
  espremer 3 colunas; colunas voltam a partir de 720px. Fallback
  público (sem escalas no banco) usa o mesmo cartão. Nenhum dado,
  corte (`slice(0, 3)`) ou texto mudou.
- **Avisos**: mesma lista, coluna de leitura sobre a foto gerada
  `avisos`; título/quando/conteúdo e estado vazio preservados.
- **Notícias**: cartões em grade (1 coluna no celular, 2 a partir
  de 860px) sobre a foto `acao`; conteúdo integral preservado,
  com `white-space: pre-line` para não perder as quebras do texto
  publicado; limite de 30 e estado vazio intactos.

## Correção do print de Jean (menu duplicado)

Print de 26/12/2026 em "Escalas e Agenda": cabeçalho claro com
abas de palavras (Início, Início, Programação, Músicas, Avisos…)
e o menu de ícones sobre a foto logo abaixo.

Causa: `/reuniao-publica/escalas` reexporta `app/escalas/page.tsx`
(que monta os ícones de `/escalas`), mas a rota não estava nas
listas-fonte — o cabeçalho não sabia que era tela migrada e mantinha
as abas de palavras + fundo opaco. O mesmo valia para
`/reuniao-publica/programacao` (reexporta `/programacao`).

Correção na origem: as duas rotas-alias entram em
`ROTAS_MENU_ICONES` (`lib/menu-icones.ts`) e
`ROTAS_CABECALHO_SOBRE_FOTO` (`lib/site-header-overlay.ts`) — sem
abas, sem breadcrumb, cabeçalho transparente, grupo Reunião aceso
no popover. O "Início" duplicado vinha de `lib/public-nav.ts`: o
primeiro link do grupo Reunião tinha `shortLabel: "Início"` e o
cabeçalho prefixa outro "Início" (/) às abas; o rótulo curto virou
"Visão geral" (igual ao label), o que também clareia o popover.

## Testes

- `tests/corpo-listas.test.ts` (novo): base única nas 3 telas, foto
  pela chave, Escalas sem estilo inline de layout, conteúdo
  integral de Notícias, campos/estados vazios, foto sticky única,
  vidro opaco, alvo 44px/foco/reduced-motion, CSS no layout.
- `tests/menu-icones.test.ts`: lista completa com os 2 aliases,
  alias sem abas/breadcrumb com grupo Reunião, e nenhum grupo com
  rótulo de aba repetido (regressão do Início duplicado).
- `tests/site-header-overlay.test.ts`: aliases com cabeçalho sobre
  foto (o teste anterior afirmava o contrário para escalas).

## Riscos / conferir no celular de Jean

- **Sticky + 100vw**: fundo fixo atrás de lista longa; conferir
  rolagem sem tremida e sem rolagem horizontal no celular
  (overflow-x: clip; se algum navegador antigo falhar, a foto
  cobre a lista inteira esticada — legível, só menos bonita).
- **Blur em lista longa**: `backdrop-filter` em muitos cartões
  pode pesar em celular fraco; se travar a rolagem, baixar o blur
  ou a opacidade do véu é ajuste de 1 linha no CSS novo.
- **Foto repetida herói × corpo**: é a mesma foto da tela (de
  propósito, efeito de continuidade); se ficar repetitivo, a troca
  é só a chave no componente.
- Site não rodado localmente: validação visual no celular após
  merge+deploy, como nas fatias anteriores (sem preview).
