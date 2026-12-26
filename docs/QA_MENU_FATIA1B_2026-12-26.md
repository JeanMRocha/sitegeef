# QA — Menu de ícones, fatia 1b (restante das públicas com foto)

Data: 26/12/2026. Base: `main` em `a4b67c9` (fatia 1a publicada, 7
telas migradas). Decisão de Jean: mesma base em todas as telas, em
fatias; menu de ícones é a navegação, título identifica a página
(sem breadcrumb, sem abas de palavras nas migradas).

## Escopo — 19 rotas, nenhuma exigiu mudança estrutural

Diretas com `PublicHero compact`:

| Rota | Foto | Grupo aceso |
|---|---|---|
| `/estatuto-e-regras` | `fachada` (foco `center 30%`) | A Casa |
| `/identidade-visual` | `fachada` (30%) | A Casa |
| `/escalas` | `salao` (52%) | nenhum* |
| `/reuniao-publica/avisos` | `salao` (52%) | Reunião |

Via `ContentPageView` (herói fotográfico; foto por `resolveHeroImage`):

| Rota | Foto | Grupo aceso |
|---|---|---|
| `/reuniao-publica/leitura` | `salao` (52%) | Reunião |
| `/participe/doacoes` | `acao` (28%) | Participe |
| `/participe/voluntariado` | `acao` (28%) | Participe |
| `/programacao` | `salao` (52%) | nenhum* |

Slugs de conteúdo (`app/[slug]`, rota = `/<slug>`, sem lista na tela):

| Rota | Foto | Grupo aceso |
|---|---|---|
| `/atividades`, `/estudos` | `salao` (52%) | Atividades |
| `/evangelizacao`, `/atendimento-fraterno`, `/evangelho-no-lar` | `fachada` (30%) | Atividades |
| `/participe` | `acao` (28%) | Participe |
| `/doacoes`, `/ao-vivo`, `/lgpd`, `/cookies`, `/privacidade` | `fachada` (30%) | nenhum* |

\* Fora de `PUBLIC_NAV_GROUPS`: nenhum ícone aceso, sem erro — mesmo
comportamento de `/contato` e da Home. Incluir essas telas num grupo é
decisão de navegação à parte, não desta fatia.

## O que muda

- `lib/menu-icones.ts` e `lib/site-header-overlay.ts`: as 19 rotas
  entram nas duas listas (fonte única de cada comportamento). Total
  migrado: 26 rotas.
- Telas diretas derivam da lista (`menuIcones={rotaUsaMenuIcones(...)}`,
  breadcrumb só se `rotaExibeBreadcrumb(...)`), padrão da fatia 1a.
- `ContentPageView` ganha prop opcional `rota`: o slug é chave de
  conteúdo e nem sempre é a rota (`participe-doacoes` mora em
  `/participe/doacoes`, idem voluntariado e leitura). A tela informa só
  o fato da rota; a decisão de migrar continua só nas listas. Sem a
  prop, vale `/${slug}` (slugs de conteúdo, Quem Somos).
- Celular: cabeçalho transparente sobre a foto, menu de ícones no topo,
  título embaixo, sem abas/breadcrumb. Desktop: cabeçalho sobre a foto,
  fundo ao rolar — igual às fatias anteriores. Nenhum CSS/componente
  novo; botões de ação do herói preservados (ex.: "Minha Área" no
  estatuto, guia do Evangelho no Lar).
- Reversível rota a rota: tirar da lista restaura abas + breadcrumb +
  cabeçalho antigo naquela tela.

## Fora desta fatia (documentado)

- `/agenda` (slug especial `AgendaView`, sem foto) e `/biblioteca`
  (página própria sem herói fotográfico): fatia 2, menu com fundo.
- `/reuniao-publica/programacao`, `/reuniao-publica/escalas`,
  `/reuniao-publica/live`, `/biblioteca/leitor`,
  `/biblioteca/livros/[id]`, `/cadastro-tarefeiro`,
  `/evangelho-no-lar/guia`: sem foto no topo, fatia 2.
- Músicas de palco/controle e `/login`: superfícies especiais.
- Minha Área/perfil (fatia 3, resolve o E3) e admin (fatia 4).

## Riscos por foto (conferir no celular, claro e escuro)

- `fachada` (30%) é a foto nova nesta fatia (estatuto, identidade,
  evangelização, atendimento, evangelho, doações, ao vivo, legais):
  conferir trecho claro do céu/fachada atrás de logo e rótulos.
- `salao` (52%) e `acao` (28%) já validadas nas fatias anteriores;
  risco residual é ponto focal (rosto atrás do menu) nas telas novas.
- Herói não compacto (slugs com história editorial, ≥2 seções): menu
  no topo + título/subtítulo — conferir primeira dobra sem sobreposição.
- `/evangelho-no-lar`: herói compacto com botão de ação; conferir
  menu + título + botão na primeira dobra.
- Sem emulação mobile nem preview neste ambiente: validação visual é
  no celular de Jean após merge + deploy, tela a tela.

## Testes

- `tests/menu-icones.test.ts`: lista completa (26 rotas), breadcrumb
  ausente nas 19, montagem pela fonte única nas diretas (aspas simples
  ou duplas — lição da #44), `rota` explícita nas via ContentPage,
  grupo ativo por rota (incl. sem grupo).
- `tests/site-header-overlay.test.ts`: opt-in das 26 rotas, estado
  sobre-foto/rolado em amostra da 1b, sem-foto segue fora (agenda,
  biblioteca, escalas da reunião).
- Gates da PR: testes, type-check, lint, design-system; merge só com
  CI verde do sha exato.
