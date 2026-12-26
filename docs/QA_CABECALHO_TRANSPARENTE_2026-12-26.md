# QA — Protótipo do cabeçalho transparente sobre a foto (Home + Quem Somos)

Data: 2026-12-26 · Base: `main` em `5e06fdc` · Especificação:
`docs/CABECALHO_TRANSPARENTE_ESPECIFICACAO.md` (PR #34).

## O que muda

- Novo `lib/site-header-overlay.ts`: fonte única do opt-in (rotas `/` e
  `/quem-somos`) e da regra de estados (`sobre-foto`, `rolado`, `sem-foto`),
  com limiar de rolagem de protótipo (fundo após 24px, retorno até 8px,
  histerese entre eles) e menu aberto sustentando o fundo.
- `components/site-header.tsx`: lê a regra, escuta rolagem (passivo + rAF)
  só nas rotas opt-in e expõe `data-header-state` para auditoria/teste.
  Navegação, dropdowns, abas e ações inalterados; admin segue sem header.
- `styles/site-header.css` (bloco novo ao final, tudo sob
  `.site-header--overlay`): cabeçalho fixo sobre a foto na largura do shell,
  transparente com texto claro e véu de topo no estado sobre-foto, fundo
  atual ao rolar, `env(safe-area-inset-top)`, foto encostando no topo
  (`:has` remove respiro do shell e margem do herói só no opt-in),
  respiro do conteúdo do herói, `scroll-margin-top` para âncoras, alvos
  ≥44px iguais nos dois estados, foco visível claro sobre a foto e
  transição desligada em `prefers-reduced-motion`.
- `tests/site-header-overlay.test.ts`: opt-in, estados/histerese, menu
  aberto, telas sem opt-in/admin e contrato visual do CSS.

## Razões e direções

- Corte menor (sem refatoração): nenhum arquivo de página, herói ou token
  foi tocado; replicar depois = adicionar rota na fonte única após conferir
  a foto da tela.
- Logo sem variante clara conhecida: vidro escuro atrás da marca no estado
  sobre-foto garante leitura sem redesenhar logo. Se Jean preferir sem
  vidro, é remover um bloco CSS após ver a tela.
- Véu de protótipo `rgba(18,8,14,.55→0)` em ~altura do cabeçalho + 3.5rem:
  mais forte que o topo do overlay atual (`.25`) para o menu ler no trecho
  claro; ajustar pela matriz de screenshots, não por chute.
- Altura igual entre estados: só fundo/borda/cor transitam (200ms atuais).
  Nas rotas opt-in o cabeçalho fica um pouco mais alto que hoje no mobile
  (abas e ações em 44px), nos dois estados.

## Consequências e riscos

- Sem preview automático (Vercel desinstalada em 26/12/2026): aprovação
  visual é por screenshots locais ou após merge + deploy com CI verde.
- `:has()` exige navegador moderno; sem suporte, o cabeçalho fixo sobrepõe
  mas o herói mantém respiro/margem atuais (degrada, não quebra).
- Recarregar a página já rolada: estado inicial assume topo e o efeito
  corrige no primeiro frame (possível piscada breve, conferir).
- Menu do usuário aberto no topo: painel já é sólido; o fundo do cabeçalho
  só é forçado para dropdown de grupo (estado conhecido no componente).
- Ponto focal da fachada (`center 30%`) pode precisar de ajuste fino com a
  foto subindo; não alterado neste protótipo.

## Caminho de volta

Reverter o merge (ou esvaziar `ROTAS_CABECALHO_SOBRE_FOTO`) devolve o
cabeçalho atual em todas as telas; nenhum dado/migration envolvido.

## Matriz de screenshots a conferir (antes/depois)

Telas: Home, Quem Somos · Viewports: 390×844, 768×1024, 1440×900 ·
Estados: topo sobre-foto, rolado, dropdown aberto, menu do usuário aberto,
abas mobile (Quem Somos), HeroIconNav aberto (Home) · Temas: light e dark ·
Um passe com movimento reduzido. Medir: altura recuperada na primeira
dobra, contraste no pior trecho atrás do cabeçalho (meta ≥4.5:1 no menu),
overflow horizontal, CLS do herói e alvos de toque.
