# QA — Menu de ícones, fatia 1a (públicas com foto)

Data: 26/12/2026. Base: `main` em `9f5bbc0` (PR #43 publicada).
Decisão de Jean: mesma base em todas as telas, em fatias; menu de
ícones é a navegação, título identifica a página (sem breadcrumb).

## Escopo

Cinco telas públicas com herói fotográfico compacto (`PublicHero`
`compact`), todas já com foto — nenhuma exigiu mudança estrutural:

| Rota | Foto do herói | Grupo aceso | Subpáginas (popover) |
|---|---|---|---|
| `/noticias` | `acao` (ação fraterna, foco `center 28%`) | Participe | Voluntariado, Doações, Notícias |
| `/reuniao-publica` | `salao` (salão, foco `center 52%`) | Reunião | Programação, Músicas, Avisos, Leituras, Escalas, Ao vivo |
| `/contato` | `sede` (sede, foco `center 42%`) | nenhum* | — |
| `/institucional` | `pioneiros` (foto histórica P&B, foco `center 24%`) | A Casa | Quem somos, Credibilidade, Estatuto, Marca |
| `/biblioteca/livros` | `salao` (salão, foco `center 52%`) | Biblioteca | Livros, Leitor |

\* `/contato` não pertence a nenhum grupo de `lib/public-nav.ts`:
nenhum ícone aceso (mesmo comportamento da Home), sem erro. Se Jean
quiser Contato dentro de um grupo, é decisão de navegação à parte.

## O que muda

- `lib/menu-icones.ts` e `lib/site-header-overlay.ts`: as cinco rotas
  entram nas duas listas (fonte única de cada comportamento).
- Cada tela monta `menuIcones={rotaUsaMenuIcones("<rota>")}` e só passa
  breadcrumb se `rotaExibeBreadcrumb("<rota>")` — derivado da lista,
  sem regra própria: tirar a rota da lista reverte a tela inteira
  (abas de palavras + breadcrumb + cabeçalho antigo).
- Celular: cabeçalho transparente sobre a foto, menu de ícones no topo
  logo abaixo dele (mesmo desenho da Home/Quem Somos), título embaixo,
  sem abas de palavras e sem breadcrumb. O herói compacto ganha a
  altura já prevista na base (`.story-hero:has(> .menu-icones--topo)`,
  480–660px no celular) para menu e título não se sobreporem.
- Desktop: menu de ícones some (≥720px, como na Home) e o cabeçalho de
  palavras passa a ficar sobre a foto, transparente no topo e com
  fundo ao rolar — igual Home/Quem Somos.
- Botões de ação do herói preservados ("Ver agenda" em notícias,
  "Área do leitor" em livros).

## Riscos por foto (conferir no celular, claro e escuro)

- Véu de topo e cápsula de vidro do logo já existem na base; o risco é
  trecho claro da foto atrás do menu/logo.
- `/institucional` (pioneiros P&B, foco alto `24%`): maior risco —
  rostos/fundo claro no topo; conferir logo e rótulos dos ícones.
- `/reuniao-publica` e `/biblioteca/livros` (salão, foco `52%`):
  paredes claras do salão atrás do cabeçalho; conferir contraste.
- `/noticias` (ação fraterna, `28%`) e `/contato` (sede, `42%`):
  pessoas/fachada no topo; conferir ponto focal (rosto atrás do menu).
- Desktop: herói compacto (200–275px) com cabeçalho sobreposto — o
  respiro do título já vem da base; conferir título/botão não cortados.
- Sem emulação mobile nem preview neste ambiente: validação visual é
  no celular de Jean após merge + deploy, tela a tela.

## Testes

- `tests/menu-icones.test.ts`: lista completa das rotas migradas,
  breadcrumb ausente nas cinco, montagem pela fonte única em cada
  arquivo da fatia, grupo ativo por rota (contato sem grupo).
- `tests/site-header-overlay.test.ts`: opt-in das sete rotas, estado
  sobre-foto/rolado nas telas da fatia, 1b ainda fora.
- Gates da PR: testes, type-check, lint, design-system; merge só com
  CI verde do sha exato.

## Fora desta fatia

Fatia 1b (restante com foto: estatuto, identidade visual, escalas,
avisos, leitura, slugs de conteúdo, participe/*, programação),
públicas sem foto, Minha Área/perfil e admin — mesma base, fatias
próprias. Reversível rota a rota pelas duas listas.
