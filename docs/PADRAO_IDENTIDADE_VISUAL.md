# Rascunho — documento único de identidade visual (para aprovação)

> **Destino proposto no repositório:** `docs/PADRAO_IDENTIDADE_VISUAL.md`
> (segue o nome já usado por `docs/PADRAO_TEMA_CONTRASTE_IDENTIDADE.md`; alternativa
> `docs/IDENTIDADE_VISUAL.md` — decisão de Jean, ver `RESUMO.md`).
> Este arquivo é só proposta local. Nada foi escrito no GitHub.
>
> **Base de leitura:** `JeanMRocha/sitegeef`, branch `main`,
> commit `f01bc9565a01d2c5f548f3181435c48e62264522` (`f01bc95`, 25/12/2026),
> o mesmo ref da auditoria de 25/12/2026 e 10 commits à frente do deploy
> `fead115` (só dependências/CI: Next 16.5.3, TypeScript 6.0.3, upload-artifact;
> nenhuma mudança visual nesses 10 commits, pelo compare `fead115...f01bc95`).
> O conector GitHub oficial estava `not_connected`; a leitura foi pelo conector
> customizado já existente (`custom.github`), somente GET.

---

<!-- A partir daqui, o texto como iria para o repositório. -->

# Padrão de Identidade Visual do GEEF

## 1. Para que serve este documento

Este é o documento único do padrão visual das telas do site do GEEF. Toda tela
nova, toda mudança de tela e toda funcionalidade com tela seguem a essência
descrita aqui. Fazer mudança de tela fora deste padrão é retrabalho: a tela
nasce no padrão novo ou espera a base dele.

**Referência de essência:** a **Home** (`/`) e **Quem Somos** (`/quem-somos`).
São as únicas telas onde o modelo novo está aplicado integralmente — foto,
mudança de comportamento e ícones dinâmicos juntos. Todo o resto é aplicação
parcial/híbrida ou modelo antigo, em migração gradual (ver inventário e plano
no fim deste documento). Usar uma peça do padrão (por exemplo, só o herói
fotográfico) não torna uma tela "integral": integral é o conjunto revisado —
foto, composição, ícones, movimento, mobile e contraste.

### Relação com a documentação existente (não duplicar)

| Documento | Papel depois deste |
|---|---|
| `docs/PADRAO_TEMA_CONTRASTE_IDENTIDADE.md` | Anexo operacional de tema/contraste/botões. As regras de contraste e de botão dele continuam valendo e são referenciadas aqui, não copiadas. |
| `docs/ADMIN_RESPONSIVE_STANDARD.md` | Contrato do shell admin (faixas 1024/768/767, drawer, viewports). Continua valendo para o shell; este documento cobre o conteúdo das telas. |
| `docs/ADMIN_MODULE_CHECKLIST.md` | Estrutura/dados/segurança de módulo admin. Ganha um item apontando para o checklist de tela deste documento. |
| `docs/UI-CATALOG.md` / `docs/UI_VIEW_STANDARDS.md` | Catálogo de componentes admin e padrão de view admin. Devem ser atualizados na migração do admin para não mandarem usar `area-hero` como padrão novo. |
| `docs/IDENTITY_SYSTEM*.md`, docs de dark mode/contraste datados | Histórico. Não são referência; em divergência, vale este documento + o código dos tokens. |
| `docs/INDEX.md` | Deve listar este documento na seção Visual, como primeira entrada. |

Em divergência entre documento e código das telas de referência, o código da
Home/Quem Somos mostra o que existe; este documento registra o que deve ser.
Divergência encontrada se corrige no documento ou no código, na mesma PR —
nunca se deixa os dois dizendo coisas diferentes em silêncio.

## 2. A essência (extraída só da Home e de Quem Somos)

Cinco traços, sempre juntos:

1. **Foto real da casa como matéria-prima.** A tela abre com fotografia da
   casa (fachada, salão, pioneiros, ação fraterna), em largura total
   (full-bleed), com ponto focal definido por foto. Não é ilustração, não é
   banco de imagem genérico, não é gradiente no lugar da foto.
2. **Texto sobre a foto, protegido por véu.** Título serifado grande em branco
   quente sobre overlay escuro uva/videira em degradê. O véu existe para
   leitura, não para esconder a foto.
3. **Vidro (glass) discreto para o que flutua.** Cartões translúcidos com
   desfoque e saturação sobre a foto — claros ou escuros alternando — com
   borda fina clara, raio grande e sombra profunda suave. O vidro mostra a
   foto atrás; não é cartão opaco com transparência decorativa.
4. **Ícone SVG vivo, com rótulo.** Navegação e ações por ícone de traço fino
   em círculo/retângulo de vidro, que responde a hover, foco e estado ativo
   (eleva, clareia, abre submenu flutuante). Ícone sempre acompanhado de texto
   visível ou nome acessível. Emoji não é ícone.
5. **Movimento calmo e editorial.** Entrada suave ao rolar, assentamento lento
   da foto, parallax leve, hover que eleva 2–4px. Nada pisca, nada gira sem
   função, tudo respeita `prefers-reduced-motion`.

Composição editorial que amarra os cinco: kicker espaçado em caixa alta,
título serifado, respiro generoso, cenas alternadas esquerda/direita com
numeração, papel quente fora da foto, uva institucional como cor de ação e
videira como cor de apoio. A assinatura manuscrita (Dancing Script) é o toque
humano — usada com parcimônia, nunca como fonte de interface.

**O que não é o padrão:** cartão branco genérico sobre fundo cinza; tabela ou
formulário sem hierarquia; emoji como ícone de ação; cor nova fora da paleta;
animação chamativa; foto decorativa sem relação com o assunto; tela que só
funciona no desktop.

## 3. Como as telas de referência fazem (código atual)

### 3.1 Home — `app/page.tsx`, `styles/globals.css:6447` em diante, `6633` em diante

- Herói fotográfico full-bleed `story-hero story-hero--home`
  (`app/page.tsx:113-135`): foto da fachada
  (`/images/geef/geef-fachada-2026.jpg`, `objectPosition: center 30%`),
  overlay, título, motto manuscrito, navegação por ícones e carrossel de
  encontros lado a lado (grade 1.3fr/0.72fr; empilha até 860px).
- Altura do herói: `clamp(480px, 74vh, 660px)`; herói editorial comum
  `clamp(410px, 64vh, 590px)`; herói compacto `clamp(200px, 28vh, 275px)`
  (`styles/globals.css:6638-6654`, `7063-7071`).
- Overlay do herói (dois degradês sobrepostos, `globals.css:6667-6673`):
  `linear-gradient(108deg, rgba(24,9,18,.84), rgba(42,14,32,.62) 48%, rgba(18,44,32,.42))`
  + `linear-gradient(180deg, rgba(18,8,14,.25), rgba(18,8,14,.52))`.
  É uva escuro à esquerda (onde fica o texto) abrindo para videira à direita.
- Foto assenta devagar: `story-hero-settle` 1.6s, de `scale(1.09)` a
  `scale(1)`, curva `cubic-bezier(0.22, 1, 0.36, 1)` (`globals.css:6656-6664`,
  `7652-7659`). Conteúdo entra com `geef-fade-up` 520ms na mesma curva.
- Mosaico "Explore o GEEF" (`app/page.tsx:86-110,137-162`): três fotos reais
  (pioneiros `center 22%`, salão `center 58%`, ação fraterna `center 28%`),
  cartão-foto raio 20px, altura mínima 210px, overlay
  `linear-gradient(180deg, rgba(20,10,16,.12), rgba(20,10,16,.78))`, título
  serifado 1.45rem sobre a foto, zoom da foto a `scale(1.06)` em 520ms no
  hover/foco (`globals.css:6465-6524`). Grade de 3 colunas; 1 coluna até 860px.
- Carrossel de encontros (`components/home-schedule-carousel.tsx`): cartão
  glass escuro (`rgba(255,255,255,.08)`, blur 14px saturate 135%, raio 18px),
  troca automática a cada 5,2s, pausa em hover/foco, barras clicáveis de
  progresso, sem avanço automático com movimento reduzido. Título serifado
  `clamp(1.4rem, 2.3vw, 1.8rem)`.

### 3.2 Quem Somos — `app/[slug]/page.tsx` → `components/content-page.tsx` → `components/editorial-story.tsx`

- Quem Somos tem 4 seções (`lib/site-data.ts:154` em diante), então
  `ContentPageView` usa herói não-compacto + `EditorialStory`
  (`components/content-page.tsx:45-83`). Foto do herói: fachada
  (`resolveHeroImage("quem-somos")` → `"fachada"`).
- `PublicHero` (`components/public-hero.tsx`): mapa fechado de 5 fotos com
  ponto focal — fachada `center 30%`, salão `center 52%`, pioneiros
  `center 24%`, ação `center 28%`, sede `center 42%` — mais breadcrumb,
  título, subtítulo/intro e ação opcional.
- Cenas editoriais (`components/editorial-story.tsx:39-155`): cada seção é
  uma cena full-bleed (`clamp(420px, 68vh, 620px)`), foto de fundo, scrim em
  degradê lateral + vertical, glow suave uva/videira, cartão glass alternando
  claro/escuro e lado esquerdo/direito, kicker numerado (`01 · Título`),
  pontos com entrada escalonada (atraso `180ms + i*110ms`).
- Cartão glass da cena (`globals.css:7537-7591`): largura até 34rem, raio
  26px, `backdrop-filter: blur(22px) saturate(150%)`; claro
  `rgba(255,251,247,.74)` com texto `#1f1916`; escuro `rgba(26,11,20,.66)`
  com texto `#fffaf5`; entrada por `IntersectionObserver` (limiar 0.14),
  760–820ms, com parallax leve (`--parallax`, ±28px na foto, 18px no cartão)
  e elevação de 4px no hover. Sem movimento: tudo visível de imediato.
- Limite conhecido, a corrigir na migração e não a copiar: as fotos das cenas
  são uma lista fixa de 4 imagens reutilizadas ciclicamente
  (`editorial-story.tsx:13-38`), sem relação garantida com o assunto da seção.
  No padrão, cada cena escolhe a foto pelo assunto (regra da seção 6).

### 3.3 Tipografia

Fontes auto-hospedadas via Fontsource (`app/layout.tsx:3-11`):

| Uso | Fonte | Pesos carregados | Onde |
|---|---|---|---|
| Títulos | Fraunces (`--font-heading`) | 500, 600, 700 | H1 do herói, H2 das cenas, títulos de cartão |
| Texto/interface | Plus Jakarta Sans (`--font-body`) | 400, 500, 600, 700 | corpo, navegação, botões, formulários |
| Assinatura/motto | Dancing Script (`--font-script-next`) | 500, 600 | só motto/assinatura, nunca interface |

Tamanhos conferidos nas referências: H1 do herói
`clamp(2.4rem, 5.2vw, 4.1rem)`, peso 600, `line-height 1.04`,
`letter-spacing -0.025em`, largura máxima 16ch; H1 compacto
`clamp(1.9rem, 3.8vw, 2.95rem)`; H2 da cena `clamp(1.75rem, 3.2vw, 2.55rem)`;
resumo do herói `clamp(1.02rem, 1.6vw, 1.22rem)`/`1.55`; texto da cena
`clamp(0.98rem, 1.25vw, 1.08rem)`/`1.65`; kicker 0.74rem, peso 700,
`letter-spacing 0.16em`, caixa alta; motto manuscrito
`clamp(1.55rem, 2.8vw, 2.15rem)`, assinatura 0.96rem.
Escala de texto dos tokens: `--text-xs` 0.75rem a `--text-4xl` 2.25rem
(`styles/theme.css:118-125`).

### 3.4 Cores e tokens reais (valores conferidos no código)

Paleta base (`styles/theme.css:7-107`):

| Família | Valores-chave |
|---|---|
| Uva institucional | `--uva-950 #360723`, `--uva-900 #520b36`, `--uva-800 #5d0e3d`, `--uva-700 #6e1249` (ação primária), `--uva-600 #871c5b`, `--uva-500 #a33376`, `--uva-400 #c45c9b`, `--uva-300 #de8ebe`, `--uva-200 #f0c2dd`, `--uva-100 #faeaf3` |
| Videira/folha | `--videira-950 #11261c`, `--videira-900 #1b4332`, `--videira-800 #24543d`, `--videira-700 #2f6b4f` (secundária), `--videira-600 #3e8061`, `--videira-500 #5c9e7e`, `--videira-400 #8abfa5`, `--videira-300 #b8dac9`, `--videira-200 #d9ede3`, `--videira-100 #ecf4ef` |
| Papel quente | `--light-50 #faf8f5` (fundo), `--light-100 #f3efe9`, `--light-200 #e7e1d8` (borda), `--light-600 #756d65`, `--light-700 #5c554e` (texto muted), `--light-950 #1e1b18` (texto) |
| Estado | `--success #2f6b4f`, `--warning #c68619`, `--error #c23b45`, `--info #2d5ea8` |
| Dark | fundo `#11100f`, superfície `#221f1d`, texto `#f6f1ea`, muted `#d6cec4`, borda `#5a5349`; uva/videira clareados para leitura (`--uva-700 #f0a8d2`, `--secondary #7ed4a4` no dark) |

Tokens semânticos (`styles/identity-system.css`, 285 linhas): superfícies
(`--surface-primary rgba(255,255,255,.94)`, `--surface-secondary #faf7f2`,
`--surface-tertiary #f3efe9`), texto (`--text-primary #1e1b18`,
`--text-secondary #4a443e`, `--text-muted #5c554e`, `--text-hint #7a7168`),
botões (`--btn-primary-*` gradiente `#6e1249→#520b36`, secundário, terciário,
desabilitado), inputs, status, bordas, navegação (`--nav-tab-*`), modal/
popover/dropdown, tooltip, links e foco (`--link-color #6e1249`,
`--focus-outline #6e1249`, `--focus-ring rgba(110,18,73,.18)`), todos com par
dark. São os tokens a usar em tela nova — nunca hex solto.

Raios: `--radius-sm 8px`, `--radius-md 12px`, `--radius-lg 18px`,
`--radius-xl 24px` (`theme.css:111-115`); na prática editorial, 15–26px e
pílulas (999px). Sombras: `--shadow-sm 0 2px 8px rgba(30,27,24,.05)`,
`--shadow 0 12px 32px rgba(30,27,24,.07)`,
`--shadow-lg 0 24px 60px rgba(30,27,24,.11)`; sobre foto, sombras locais mais
profundas (ex.: cartão glass `0 24px 60px rgba(24,10,18,.24)`).
Espaçamento: `--space-1` 0.25rem a `--space-16` 4rem (`theme.css:126-137`).
Transições-token: `--transition-fast 160ms`, `--transition-normal 300ms`,
`--transition-slow 500ms`.

**Duplicações conhecidas (não ampliar; consolidar na etapa de tokens):**
tokens vivem em três lugares — `styles/theme.css`,
`styles/identity-system.css` e o `:root` de `styles/globals.css:4-29` (que
redefine `--bg`, `--surface`, `--text`, `--muted`, `--line`, `--uva`,
`--leaf` etc.), além de `--admin-*` em `styles/admin.css`. Exemplos de
conflito: `--radius-md` é 12px em `theme.css` e 14px em `globals.css`;
`--text-muted` é definido em `theme.css` e em `identity-system.css`;
há duas escalas de espaçamento (`--space-*` e `--spacing-*`). Tela nova usa
o token semântico de `identity-system.css`; alias legado (`--text`,
`--surface`, `--muted`, `--line`, `--uva`) só onde já existe, até a
consolidação mapear e aposentar os aliases.

### 3.5 Ícones dinâmicos — o que são e como se comportam

Não há biblioteca externa de ícones nem componente chamado "ícone dinâmico".
O comportamento vem de SVG inline `stroke="currentColor"`, traço 1.75,
pontas arredondadas, dentro de superfície de vidro que reage a estado:

- **Navegação do herói** (`components/hero-icon-nav.tsx`): 5 grupos, ícone
  20×20 em retângulo glass 44×44px, raio 15px, fundo
  `rgba(255,255,255,.14)` blur 14px saturate 140%, rótulo visível 0.7rem
  peso 600 embaixo. Hover/foco/ativo: fundo clareia para `.28` e eleva 2px
  (200ms). Toque abre popover flutuante glass
  (`rgba(255,251,247,.56)`, blur 22px saturate 150%, raio 18px, entrada
  170ms) com sublinks: ícone 15×15 em círculo 34×34px raio 11px fundo
  `rgba(110,18,73,.12)`, que no hover/foco vira uva sólido com ícone branco
  e eleva 2px; rótulo 0.63rem. Fecha com Escape, toque fora, rolagem
  reposiciona. `aria-expanded`/`aria-haspopup="menu"` presentes.
  É navegação **mobile**: some a partir de 720px
  (`globals.css:7403-7407`), onde o cabeçalho assume.
- **Conjunto público** (`components/site-icons.tsx`): grupo, calendário,
  coração, ao vivo, livro, e-mail, usuário, escudo, sol, lua, seta — mesmo
  traço 1.75, `aria-hidden`, tamanho pelo CSS do contexto.
- **Conjunto operacional** (`components/icons/index.tsx`): editar, excluir,
  salvar, buscar, música etc., traço 2 — usado em músicas e partes do admin.
  Na consolidação, um registro único de ícones elege traço/tamanhos por
  contexto e aposenta duplicações (coração/livro/e-mail/grupo/música existem
  em mais de um conjunto ou inline).

Regras que nascem daí: ícone de ação é SVG do registro, nunca emoji; ícone
nunca anda sozinho sem rótulo visível ou `aria-label` + `title`; estado
(hover/foco/ativo/aberto) se mostra em fundo + elevação + cor, não só cor;
alvo de toque mínimo 44×44px (o botão do herói tem 44px de círculo; o
popover e as barras do carrossel hoje ficam abaixo disso — corrigir ao
replicar, não copiar o defeito).

### 3.6 Movimento

| Movimento | Valor conferido | Regra |
|---|---|---|
| Curva padrão | `cubic-bezier(0.22, 1, 0.36, 1)` | entrada, elevação, popover, cena |
| Entrada de conteúdo | `geef-fade-up` 420–560ms | uma vez, sem repetir ao rolar de volta |
| Assentamento da foto | 1.6s, `scale 1.09→1` | só herói |
| Cena editorial | 760–820ms + pontos escalonados 110ms | via IntersectionObserver |
| Parallax | foto ±28px, cartão 18px, transição 1100ms | leve; desligado com movimento reduzido |
| Hover/foco | eleva 2–4px, 180–220ms | sempre junto de mudança de fundo/borda |
| Popover/menu | 140–170ms | abre perto do gatilho, fecha com Escape/fora |
| Carrossel | 5,2s, pausa hover/foco, barras clicáveis | nunca avança sozinho com movimento reduzido |
| Motto manuscrito | digita 115ms/letra, assinatura 105ms, segura 4,6s, evapora 2,2s, pausa 0,9s | só Home; com movimento reduzido, texto inteiro parado |

Movimento reduzido é parte do padrão, não enfeite: regra global em
`theme.css:171-179` zera animações/transições, e motto, carrossel e cenas
tratam `prefers-reduced-motion` no componente. Conteúdo nunca depende de
animação para existir: sem animação, a tela está completa e legível.

## 4. Regras de uso — fazer / não fazer

**Fazer**

- Abrir tela pública editorial com foto real da casa + véu + título serifado.
- Escolher foto pelo assunto, com ponto focal (`objectPosition`) testado no
  mobile e no desktop, e `alt` descritivo quando a foto informa; `alt=""` +
  `aria-hidden` só quando é fundo decorativo atrás de texto que já diz tudo
  (como no herói atual).
- Usar token semântico para cor/superfície/texto/botão/input/status/foco.
- Ícone do registro único, com rótulo, estados completos e alvo ≥44px.
- Glass só sobre foto ou sobre fundo com textura/cor que justifique o vidro;
  fora da foto, superfície de papel quente com borda e sombra suave.
- Uma ação primária por bloco; hierarquia título → resumo → ação → conteúdo.
- Desenhar mobile primeiro e conferir nos viewports do checklist.
- Light e dark conferidos na mesma entrega.

**Não fazer**

- Emoji como ícone de ação/navegação; `<svg>` novo fora do registro de ícones.
- Hex/rgba novo fora dos arquivos de token; inline style visual novo (posição
  de foto e variável CSS dinâmica são as exceções legítimas já existentes).
- Classe legada nova (`admin-*`, `area-*`, `content-card` genérico) em tela
  nova; componente legado só onde já está, até migrar.
- Foto genérica/de banco, foto repetida sem relação com a seção, texto sobre
  foto sem véu conferido, glass sobre fundo chapado sem função.
- Dancing Script fora de motto/assinatura; Fraunces em texto corrido ou
  formulário; terceira cor de marca fora de uva/videira/papel.
- Animação que esconde conteúdo, avanço automático sem pausa, parallax forte.
- Grade fixa de colunas sem breakpoint (a causa do E3: `.area-summary-grid`
  fixa 6 colunas, `globals.css:5369-5373`).
- Remendar tela antiga com CSS isolado quando a tela está na fila de migração:
  migra-se a tela, não se empilha remendo.

## 5. Tipos de tela — como a essência se adapta sem perder identidade

A essência não é "toda tela com foto gigante". É o mesmo vocabulário
(foto quando cabe, papel quente, uva/videira, serifada nos títulos, glass
onde flutua, ícone vivo com rótulo, movimento calmo) dosado pelo tipo de tela:

### 5.1 Pública editorial (Home, Quem Somos e futuras)
Herói fotográfico cheio ou compacto, cenas/cartões glass, mosaico de fotos,
ícones dinâmicos de navegação, motto só onde houver frase da casa. É a
referência integral.

### 5.2 Pública funcional (notícias, biblioteca, agenda, músicas, contato)
Herói compacto fotográfico (200–275px) + corpo funcional em papel quente:
cartões glass claros ou superfície com borda, ícones do registro, busca/
filtros com tokens de input, lista legível no mobile. Agenda, Evangelho no
Lar e músicas têm comportamento próprio forte: harmonizar vocabulário
(cabeçalho, ícones, cartões, movimento) sem apagar a função nem o palco/
projeção das músicas, que é superfície especial.

### 5.3 Interna do usuário (Minha Área, perfil, leitor)
Sem herói gigante: cabeçalho interno novo derivado do padrão — faixa com
foto discreta ou papel quente, título serifado, navegação por ícones com
rótulo (mesmo comportamento do herói: glass, elevação, estado ativo),
cartões de métrica em grade responsiva (nunca 6 colunas fixas: 2 colunas no
celular, 3 no tablet, até 6 só com largura), estados vazio/erro claros.
Perfil usa o mesmo vocabulário, não um terceiro. Login já é referência
parcial boa: fundo fotográfico com blur + modal glass
(`globals.css:7185` em diante).

### 5.4 Admin (lista, formulário, detalhe)
Densidade de trabalho sem perder identidade: shell do contrato responsivo
existente, cabeçalho de tela com kicker + título serifado + ação primária
uva, painéis em superfície papel/branca com borda e raio 18–24px, métricas
como cartão glass claro ou superfície, tabela que vira cartão no mobile
(colunas prioritárias + ações com ícone do registro e rótulo acessível),
formulário com tokens de input, foco visível, erro junto do campo e sem
perder o digitado, toast/modal nos tokens existentes. Foto no admin só onde
informa (capa de publicação, avatar, miniatura) — não como fundo de tela de
trabalho. Emoji de ação sai; entra ícone SVG com `aria-label`/`title`.
Comunicação (lista + formulário + prévia de publicação) é a tela-modelo do
admin novo.

### 5.5 Especial (projeção de músicas, login, erro, manutenção)
Função manda: projeção prioriza leitura à distância; login, foto + glass;
erro/manutenção, papel quente, título serifado, uma ação clara. Mesmo
vocabulário, dosagem mínima.

## 6. Foto e mídia

- Fonte: fotos reais da casa, do acervo do site (`public/images/geef/…`).
  Foto nova entra com origem registrada e autorização de uso conferida;
  sem isso, não publica.
- Cada uso declara ponto focal (`objectPosition`) e é conferido em
  390×844 e desktop: rosto/assunto não corta, texto não cai sobre área
  clara sem véu.
- Herói: foto decorativa de fundo (`alt=""`, `aria-hidden`) porque título e
  resumo já informam. Cena/cartão-foto que informa: `alt` descritivo curto
  (modelo das cenas atuais, PT e EN).
- Desempenho: herói é a maior imagem da tela — arquivo otimizado, dimensões
  declaradas quando for `<Image>`, `loading="lazy"` fora da primeira cena
  (como `editorial-story.tsx` já faz), sem foto gigante em cartão pequeno.
- Sem foto adequada: herói em papel quente/uva com título serifado e ícone —
  nunca foto genérica para "preencher".

## 7. Responsivo/mobile é parte do padrão (origem do E3)

Mobile não é adaptação posterior: a tela nasce no celular e cresce.

- Faixas em uso hoje (conferidas): navegação do herói e abas de contexto até
  719px, cabeçalho horizontal a partir de 720px (`site-header.css:537`);
  compacto 720–960px; cenas/mosaico empilham até 860px; shell admin
  ≤767 / 768–1023 / ≥1024 (`ADMIN_RESPONSIVE_STANDARD.md`); tokens declaram
  640/768/960/1200 (`identity-system.css:272-276`) — **as faixas divergem
  entre si** e a consolidação de tokens deve eleger um contrato único,
  registrando a decisão aqui. Até lá, tela nova usa a faixa do seu tipo
  (pública: 720/860/960; admin: 767/1023) e declara no PR qual usou.
  Nota: variável CSS não funciona em `@media` — `@media (max-width:
  var(--bp-mobile))` em `theme.css` é inválido e não deve ser copiado.
- Grade de métricas/cartões: `repeat(auto-fit, minmax(...))` ou colunas por
  faixa com mínimo legível; rótulo nunca corta nem vaza da tela (E3).
- Tabela no mobile vira cartão ou colunas prioritárias com ação acessível;
  rolagem horizontal só com affordance visível (sombra/gradiente de borda,
  aba ativa visível) — faixa rolável sem sinal foi parte do E3.
- Alvo de toque ≥44×44px; texto de interface ≥0.79rem só em aba/rótulo curto
  com contraste conferido (abas de contexto atuais: 0.79rem).
- Sem overflow horizontal em 390×844; `min-width: 0` em filhos de grade/flex
  que contêm texto longo; palavra longa quebra, não empurra a tela.
- Viewports obrigatórios de conferência: 390×844, 768×1024, 1440×900
  (admin também 1024×768 e 900×900, pelo contrato do shell).

## 8. Acessibilidade e contraste

- Texto comum ≥4.5:1; texto grande/título ≥3:1, preferindo ≥4.5:1
  (regra já vigente em `PADRAO_TEMA_CONTRASTE_IDENTIDADE.md`).
- Sobre foto, contraste se mede no pior trecho da foto atrás do texto, com
  o véu aplicado — não na média da imagem. Se o pior trecho reprova,
  escurece o véu ou muda o ponto focal; não clareia o texto além do branco.
- Foco visível sempre: contorno/anel com `--focus-outline`/`--focus-ring`,
  perceptível sobre foto e sobre papel, em light e dark. Hover sem foco
  equivalente não existe (o botão de ícone do herói hoje apaga o outline e
  só muda fundo/elevação — ao replicar, manter anel de foco visível).
- Estado nunca só por cor: ativo tem fundo + peso/borda; erro tem texto;
  sucesso tem texto.
- Teclado completo: menu/popover fecha com Escape, foco não se perde,
  ordem de tabulação segue a leitura, `aria-expanded`/`aria-current`/
  `aria-label` onde o padrão já usa.
- Movimento reduzido: tela completa e parada, sem avanço automático.
- Zoom 200% sem perda de conteúdo nem rolagem horizontal.

## 9. Evolução do padrão: cabeçalho transparente/semitransparente sobre a foto

Decisão de Jean (25/12/2026): mesmo nas telas de referência, o cabeçalho
ainda é uma faixa opaca separada da foto. O padrão evolui para cabeçalho
transparente ou semitransparente **sobre** a foto, para a imagem subir e
integrar com o cabeçalho, elevar o conteúdo e reduzir rolagem. Prototipar
primeiro na Home e em Quem Somos; só replicar depois de validado nelas.

Estado atual conferido (`components/site-header.tsx`,
`styles/site-header.css:3-21`): cabeçalho `position: sticky`, fundo
`rgba(250,248,245,.86)` com blur 14px (dark: `rgba(17,16,15,.86)`), borda
inferior, `margin-bottom: 1.5rem`; o herói compensa com
`margin-top: -1.5rem` (`globals.css:6642`), mas continua **abaixo** do
cabeçalho, não atrás dele. No mobile (<720px) somam-se as abas de contexto
roláveis dentro do cabeçalho. Logo: `/brand/logo-oficial-transparent.png`
(360×156, altura exibida 40px; 36px em 720–960px).

### 9.1 Comportamento especificado

1. **No topo, sobre a foto (telas com herói fotográfico):** cabeçalho
   sobreposto ao herói, fundo transparente ou vidro semitransparente leve,
   sem borda inferior, com degradê de contraste no topo da foto (véu
   descendente uva/preto quente, forte o bastante para logo, menu e ações
   lerem sobre foto clara ou escura). A foto começa no topo da tela; o
   conteúdo do herói ganha respiro superior igual à altura do cabeçalho +
   área segura, sem esconder título atrás do cabeçalho.
2. **Ao rolar:** assim que o cabeçalho sairia da foto (ou após limiar curto
   de rolagem, a validar no protótipo), ele ganha fundo — papel quente
   semitransparente com blur no light, carvão semitransparente no dark,
   como o fundo atual `.86` — borda inferior e texto em cor de interface.
   Transição de fundo/cor em ~200ms, sem salto de layout (altura fixa nos
   dois estados).
3. **Sem foto (tela interna/admin/conteúdo sem herói):** cabeçalho já nasce
   no estado com fundo. Transparência só existe sobre foto.
4. **Menu e painéis abertos:** dropdown, menu do usuário e popover abrem em
   superfície sólida/glass claro legível (como hoje: branco/`#24201e`, raio
   14–18px), nunca transparentes sobre a foto. Com menu aberto no topo, o
   cabeçalho pode ganhar fundo para sustentar o painel.
5. **Mobile:** marca + ações na primeira linha; abas de contexto ou
   navegação por ícones integradas sem duplicar navegação (hoje coexistem
   abas de contexto no cabeçalho e `HeroIconNav` no herói da Home — o
   protótipo decide o que fica em cada tela). Alvos ≥44px, faixa rolável
   com affordance e aba ativa visível.
6. **Área segura e altura:** `padding-top: env(safe-area-inset-top)` quando
   aplicável, altura do cabeçalho declarada em token/variável única e usada
   no respiro do herói e em `scroll-margin-top` das âncoras, para âncora
   não parar escondida atrás do cabeçalho.
7. **Ganho esperado, a medir no protótipo:** recuperar a altura do
   cabeçalho + a margem de 1.5rem hoje separando cabeçalho e foto; primeira
   dobra mostra mais foto e mais conteúdo, com menos rolagem até o
   mosaico/cenas. Se o ganho vier à custa de leitura do logo/menu, não vale.

### 9.2 Contraste sobre foto clara e escura

- Logo, links, ícones e ações no estado sobre-foto usam cor clara
  (branco quente) + véu de topo; conferir nas fotos reais do mapa do herói
  (fachada, salão, pioneiros, ação, sede), incluindo o trecho mais claro
  atrás do cabeçalho em cada viewport.
- Se o logo oficial não ler sobre foto com o véu razoável, o protótipo
  testa, nesta ordem: véu mais forte só no topo; vidro semitransparente
  atrás da marca; variante clara do logo (se existir/aprovada). Não se
  redesenha o logo dentro de PR de tela.
- Foco visível nos dois estados; estado ativo legível nos dois estados;
  dark mode conferido nos dois estados (sobre foto, light e dark tendem ao
  mesmo tratamento; ao rolar, cada um com seu fundo).

### 9.3 Critérios de aceite do protótipo (Home e Quem Somos)

- Foto encosta no topo, cabeçalho integrado, sem faixa opaca separada e sem
  buraco/margem entre cabeçalho e foto, em 390×844, 768×1024 e 1440×900.
- Logo/menu/ações legíveis no topo sobre as fotos das duas telas, light e
  dark, com contraste medido no pior trecho.
- Rolagem: fundo entra sem salto, sem piscar, sem cobrir título/âncora;
  voltar ao topo restaura o estado sobre-foto.
- Menu desktop, dropdown, menu do usuário, abas mobile e `HeroIconNav`
  funcionam por toque e teclado (Escape fecha, foco visível).
- Sem overflow horizontal, sem CLS visível do herói, conteúdo da primeira
  dobra igual ou maior que hoje (medir antes/depois).
- Movimento reduzido: troca de estado sem animação, tela completa.
- Screenshots antes/depois (topo e rolado, mobile e desktop, light e dark)
  aprovados por Jean antes de replicar para qualquer outra tela.

Detalhamento operacional do protótipo (passos, matriz de conferência e
riscos) fica no plano da PR do cabeçalho, não neste documento.

## 10. Inventário e migração (resumo; detalhe no plano)

Estados: **integral** (Home, Quem Somos), **parcial/híbrido** (usa peças do
padrão sem o conjunto: públicas com `PublicHero`/glass e corpo antigo,
login, contato, agenda/Evangelho/músicas como experiências próprias),
**antigo** (Minha Área/leitor em `area-*`, perfil em vocabulário próprio,
admin em `admin-*` com emoji e inline style). Migração gradual em PRs
pequenas, nesta ordem: documento → tokens → componentes (ícones, cabeçalho
interno, cartão/métrica, tabela responsiva) → públicas → Minha Área/perfil
(resolvendo o E3 na origem) → shell admin + Comunicação como tela-modelo →
admin por famílias → limpeza do legado por fatias. Cabeçalho transparente
prototipa nas referências antes de replicar. Nenhuma tela nova nasce no
modelo antigo; exceção só registrada, com motivo e data de revisão.

## 11. Checklist de PR de tela

Toda PR que cria ou muda tela anexa o checklist de tela preenchido, com
screenshots mobile/desktop light/dark e os gates executados. Sem evidência
visual mobile, PR de tela não fecha. (Checklist completo na seção própria do
repositório/template de PR.)

## 12. Histórico de decisões

| Data | Decisão | Motivo |
|---|---|---|
| 25/12/2026 | Home e Quem Somos são a referência integral; resto é parcial/antigo, migração gradual | Observação de Jean; mudar tela antes do padrão é retrabalho |
| 25/12/2026 | Cabeçalho evolui para transparente/semitransparente sobre a foto, prototipando nas referências | Foto subir e integrar, elevar conteúdo, reduzir rolagem |
| (a preencher na aprovação) | Este documento é a referência única; docs anteriores viram anexo/histórico | Acabar com padrão fragmentado |


---

# Checklist de PR de tela — GEEF (para colar no PR)

> Proposta local para aprovação de Jean. Depois de aprovado, este checklist
> vai para o template de PR do repositório (e é referenciado pelo documento
> de identidade). Item que não se aplica: marcar `N/A` com o motivo, não
> apagar a linha.

```markdown
## Checklist de tela (identidade visual)

Tela(s)/rota(s): 
Tipo: [ ] pública editorial  [ ] pública funcional  [ ] interna/Minha Área
      [ ] admin lista  [ ] admin formulário  [ ] admin detalhe  [ ] especial
Estado antes → depois: [ ] integral  [ ] parcial  [ ] antigo  →  [ ] integral  [ ] parcial
Documento seguido: docs/PADRAO_IDENTIDADE_VISUAL.md (seção: ___)
Exceção registrada (motivo + data de revisão), se houver: 

### Identidade e composição
- [ ] Vocabulário do padrão: papel quente, uva/videira, título serifado
      (Fraunces), texto Plus Jakarta Sans; Dancing Script só em motto/assinatura
- [ ] Uma ação primária por bloco; hierarquia título → resumo → ação → conteúdo
- [ ] Só tokens semânticos (identity-system.css); nenhum hex/rgba novo fora
      de arquivo de token; nenhum inline style visual novo (exceções:
      objectPosition e variável CSS dinâmica, citadas aqui: ___)
- [ ] Nenhuma classe legada nova (admin-*/area-*/content-card genérico);
      legado removido nesta tela: ___ / restante registrado: ___

### Foto (se a tela usa foto)
- [ ] Foto real da casa, escolhida pelo assunto, origem/autorização conferidas
- [ ] Ponto focal (objectPosition) conferido em 390×844 e desktop; assunto
      não corta; texto não cai em trecho claro sem véu
- [ ] alt descritivo (foto que informa) ou alt="" + aria-hidden (fundo
      decorativo atrás de texto que já informa)
- [ ] Arquivo otimizado; lazy fora da primeira dobra; sem foto gigante em
      cartão pequeno
- [ ] Sem foto adequada → fundo papel/uva com título e ícone (sem foto genérica)

### Cabeçalho (se a tela tem herói fotográfico)
- [ ] Cabeçalho transparente/semitransparente sobre a foto no topo; fundo
      ao rolar sem salto; tela sem foto nasce com fundo
- [ ] Logo/menu/ações legíveis sobre a foto desta tela (pior trecho medido)
- [ ] Âncora não para atrás do cabeçalho (scroll-margin-top)
- [ ] Menu/dropdown/popover sólidos e legíveis; Escape fecha; foco visível

### Ícones
- [ ] Só ícones SVG do registro único; nenhum emoji como ícone; nenhum
      <svg> novo fora do registro (ícone novo entrou no registro: ___)
- [ ] Todo ícone com rótulo visível ou aria-label + title
- [ ] Estados hover/foco/ativo/aberto visíveis (fundo + elevação, não só cor)
- [ ] Alvo de toque ≥44×44px

### Movimento e comportamento
- [ ] Movimento calmo na curva padrão; entrada uma vez; hover eleva 2–4px
- [ ] Nada avança sozinho sem pausa (hover/foco); carrossel com controle manual
- [ ] prefers-reduced-motion: tela completa e parada, sem avanço automático
- [ ] Conteúdo existe sem animação (JS/animação desligados não escondem nada)
- [ ] Estados vazio, carregando e erro claros; erro junto do campo e sem
      perder o digitado; vazio real ≠ falha de carregamento

### Mobile/responsivo (E3)
- [ ] Nasceu mobile: conferido em 390×844, 768×1024 e 1440×900
      (admin também 1024×768 e 900×900)
- [ ] Sem overflow horizontal; rótulo não corta nem vaza; palavra longa quebra
- [ ] Grade de cartões/métricas responsiva (sem nº fixo de colunas sem breakpoint)
- [ ] Tabela no mobile vira cartão/colunas prioritárias; faixa rolável tem
      affordance e item ativo visível
- [ ] Faixa de breakpoint usada declarada: [ ] pública 720/860/960  [ ] admin 767/1023

### Contraste e acessibilidade
- [ ] Texto comum ≥4.5:1; título/texto grande ≥3:1 (preferir ≥4.5:1);
      sobre foto, medido no pior trecho com o véu aplicado
- [ ] Light e dark conferidos; estado ativo/erro/sucesso nunca só por cor
- [ ] Foco visível em tudo que é clicável, sobre foto e sobre papel
- [ ] Teclado completo: tabulação na ordem da leitura, Escape fecha painéis,
      aria-expanded/aria-current/aria-label onde cabe
- [ ] Zoom 200% sem perda de conteúdo nem rolagem horizontal

### Evidência e testes
- [ ] Screenshots antes/depois anexados: mobile e desktop, light e dark
      (topo e rolado, se houver cabeçalho sobre foto)
- [ ] Gates executados e resultado citado: testes ___ / lint ___
      / lint:design-system ___ / gate:responsive-admin (se admin) ___
      / visual (se rodável) ___
- [ ] Teste de regressão novo/atualizado para o comportamento mudado: ___
- [ ] Inventário de migração atualizado (estado desta tela)
- [ ] Se criou padrão novo (token/componente/regra), documento de identidade
      atualizado nesta mesma PR
```

## Notas de uso

- PR sem tela (permissão, mensagem de erro, dado) não precisa deste
  checklist inteiro; se tocar apresentação, preenche as seções afetadas.
- Screenshot é do resultado real (preview/ambiente), não mockup.
- Gate que não deu para rodar se declara como não rodado, com o motivo —
  nunca se marca como feito sem ter rodado.
