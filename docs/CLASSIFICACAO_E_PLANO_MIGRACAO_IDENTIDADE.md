# Classificação de telas e plano gradual de migração

> Proposta local para aprovação de Jean. Nada escrito no GitHub.
> Base: auditoria de identidade de 25/12/2026 + conferência na `main`
> `f01bc9565a01d2c5f548f3181435c48e62264522` (`f01bc95`, mesmo ref da
> auditoria; 10 commits à frente do deploy `fead115`, só dependências/CI,
> sem mudança visual). Definição de Jean prevalece: **integral só Home e
> Quem Somos**; usar peça do padrão não torna a tela integral.

## 1. Critério de classificação

- **Integral:** conjunto completo revisado — foto real com véu, composição
  editorial, glass, ícones dinâmicos com rótulo, movimento calmo, mobile e
  contraste conferidos.
- **Parcial/híbrido:** usa peças do padrão (herói fotográfico, glass, ícone
  SVG) mas o corpo/comportamento ainda é antigo ou vocabulário próprio.
- **Antigo:** modelo anterior (`area-*`, `admin-*`, emoji como ícone,
  inline style, grade sem breakpoint), sem as peças novas ou só com token
  de cor.
- **Especial:** função própria que se harmoniza, não se apaga (projeção de
  músicas, guia do Evangelho no Lar, agenda funcional).

## 2. Classificação das principais telas/áreas

### Integral (referência)
| Tela | Evidência no código |
|---|---|
| Home `/` | `app/page.tsx:113-162` herói full-bleed + motto + `HeroIconNav` + carrossel glass + mosaico de 3 fotos |
| Quem Somos `/quem-somos` | slug com 4 seções → `PublicHero` fachada + `EditorialStory` (`components/content-page.tsx:45-83`, `lib/site-data.ts:154`) |

### Parcial/híbrido
| Área | O que já tem do padrão | O que falta |
|---|---|---|
| Públicas com `PublicHero` direto: `/reuniao-publica`, `/reuniao-publica/avisos`, `/noticias`, `/institucional`, `/identidade-visual`, `/estatuto-e-regras`, `/escalas`, `/biblioteca/livros` | herói fotográfico, em parte cartões glass (notícias usa `content-card--glass`, conferido) | corpo volta a `content-card`/tabela genérica, inline style, sem ícones dinâmicos nem cenas; `/identidade-visual` fala da marca mas não é o manual e usa `<style>` local |
| Slugs de conteúdo via `ContentPageView` (demais slugs, `/participe/doacoes`, `/participe/voluntariado`, `/reuniao-publica/leitura`) | herói + `EditorialStory` quando 2+ seções, ou grade compacta | foto de cena é lista fixa cíclica sem relação com a seção; conjunto não revisado tela a tela — pela definição de Jean, não é integral |
| `/programacao` | herói compacto + diagrama de sequência com ícones SVG | corpo e ícones fora do registro único |
| Contato | `PublicHero` + faixa de canais + cartões expansíveis + ícones SVG próprios | vocabulário próprio, não consolidado |
| Login `/login` | fundo fotográfico com blur + modal glass (`login-page--immersive`) | tela isolada; cabeçalho sobre foto ainda não |
| Agenda `/agenda` (especial) | comportamento próprio forte, animações, troca de dia mobile | sem `PublicHero`/composição editorial; harmonizar vocabulário |
| Evangelho no Lar (especial) | guia/sessão interativos próprios | idem agenda |
| Músicas públicas `/musicas`, `/musicas/passes` (especial) | controle/exibição próprios de palco | usam `content-hero` antigo, não `PublicHero`; projeção é superfície especial |
| `/biblioteca/livros/[id]` | página de detalhe funcional | `content-hero` próprio, fora do `PublicHero` |

### Antigo
| Área | Evidência |
|---|---|
| Minha Área `/minha-area`, leitor `/leitor`, `/leitor/historico`, `/leitor/associacao` | `area-page`/`area-hero`/`area-summary-*` (`globals.css:5252` em diante; conferido em `app/minha-area/page.tsx:356-397`), sem foto nem ícones dinâmicos; `.area-summary-grid` fixa 6 colunas sem breakpoint (`globals.css:5369-5373`) = causa do E3 |
| Perfil `/perfil` | shell próprio `profile-page-modern`/`profile-shell-*`: terceiro vocabulário |
| Admin inteiro (242 `page.tsx` em `app/admin/**`, de 283 no total) | shell `AdminHeader` + abas + contexto, sem herói/ícones dinâmicos; `admin-page` em 201 arquivos, `admin-card` 157, `admin-form` 110, `admin-table` 99; componentes novos (`AdminPanel`, `AdminPageHeader`, `AdminMetricCard`, `AdminAreaPage`) quase sem uso; `area-hero` reaproveitado em 41 arquivos; emoji como ícone: 522 ocorrências em 135 arquivos (111 no admin); inline style: 644 em 104 arquivos (contagens da auditoria em `f01bc95`) |
| CSS legado | `globals.css` 12.339 linhas/~252 KB, `admin.css` 3.995 linhas, tokens em 3 lugares + `--admin-*`, classes redefinidas várias vezes, breakpoints divergentes (640/768/960/1200 × 767/1023/1199 × 720 × 860) |

Números de contagem são da auditoria no mesmo ref; nesta etapa conferi
diretamente Home, Quem Somos (via slug/content-page), cabeçalho, tokens,
Minha Área (classes), notícias e login. Não recontagem completa de 283
páginas — inventário fino por rota é a primeira entrega do plano.

## 3. Plano gradual em PRs pequenas

Ordem: **documento → tokens → componentes → públicas → Minha Área/perfil →
shell admin/Comunicação modelo → admin por famílias → limpeza.**
Cabeçalho transparente entra como protótipo nas referências logo após a
base de componentes (ou junto dela, se Jean preferir ver o efeito antes),
e só replica depois de aprovado. Correções sem tela (ex.: permissão de
escrita, mensagens de erro) não esperam este plano; PR de tela nasce no
padrão novo ou espera a base.

Cada PR: pequena, reversível, uma família/assunto, screenshots
mobile/desktop light/dark, checklist de tela preenchido, inventário
atualizado na mesma PR, exceção registrada com motivo e data de revisão.

### Etapa 0 — Documento e inventário (sem mudar tela)
- PR: `docs/PADRAO_IDENTIDADE_VISUAL.md` (rascunho `01-…`), entrada no
  `docs/INDEX.md`, apontamentos nos docs existentes (anexo/histórico),
  checklist de tela no template de PR, tabela de inventário de telas com
  estado (integral/parcial/antigo/especial) por rota principal.
- Sai quando: documento aprovado por Jean e linkado; nenhuma tela muda.

### Etapa 1 — Tokens (sem mudar visual, ou só o inevitável registrado)
- Eleger fonte única e mapear aliases legados (`--text`, `--surface`,
  `--muted`, `--line`, `--uva`, `--leaf`…) para tokens semânticos;
  resolver conflitos conhecidos (`--radius-md` 12×14px, `--text-muted`
  duplicado, duas escalas de espaçamento); eleger contrato único de
  breakpoints e registrar no documento; corrigir `@media` com `var()`
  inválido em `theme.css`.
- Congelar o novo: lint/gate que reprova hex/inline/emoji novo fora de
  allowlist datada e decrescente (base nos validadores existentes).
- Sai quando: tela nova só tem um caminho de token; visual conferido sem
  regressão nas referências.

### Etapa 2 — Componentes-base
- Registro único de ícones (consolidar `site-icons.tsx`,
  `components/icons/index.tsx`, ícones do `HeroIconNav` e inline avulsos;
  traço/tamanhos/estados definidos; emoji proibido em tela migrada).
- Cabeçalho interno novo (Minha Área/perfil/admin), cartão glass claro/
  escuro, cartão de métrica responsivo, botão/campo/tabela responsiva,
  estado vazio/erro, toast/modal — extraídos dos melhores exemplos,
  mantendo compatibilidade visual onde já usado.
- **Protótipo do cabeçalho transparente** na Home e Quem Somos
  (especificação `02-…`), aprovação de Jean sobre screenshots.
- Sai quando: componentes existem, documentados, com teste; protótipo do
  cabeçalho aprovado ou ajustado.

### Etapa 3 — Públicas (uma família por PR)
- Notícias (lista/detalhe) primeiro — liga com o fluxo de publicação, que
  deve nascer no padrão; depois biblioteca, agenda (harmonizar), músicas
  públicas (sem quebrar projeção), contato, institucionais/estatuto/
  escalas/identidade-visual, slugs de conteúdo com foto por seção.
- Cabeçalho transparente replica só nas telas com herói, conferindo a
  foto de cada uma.
- Sai quando: públicas sem `content-card` genérico nem inline visual novo;
  inventário atualizado.

### Etapa 4 — Minha Área e perfil (E3 na origem)
- Redesenhar já no padrão: cabeçalho interno, navegação por ícones com
  rótulo, métricas em grade responsiva (2 colunas no celular), cartões,
  estados claros. Não remendar a grade de 6 colunas isolada — exceção só
  para overflow que impeça uso, marcado temporário.
- Perfil entra no mesmo vocabulário; leitor junto.
- Sai quando: E3 fechado com evidência no celular (390×844 e aparelho
  real se possível).

### Etapa 5 — Shell admin + Comunicação modelo
- Shell: header/abas/contexto com affordance mobile, aba ativa visível,
  ícones do registro, tokens consolidados; manter contrato responsivo do
  shell (`ADMIN_RESPONSIVE_STANDARD.md`).
- Comunicação (lista + formulário + prévia) como tela-modelo do admin
  novo: é onde a notícia dos 99 anos vai nascer no padrão.
- Sai quando: modelo aprovado por Jean; demais famílias copiam o modelo.

### Etapa 6 — Admin por famílias
- Ordem sugerida por impacto/uso (confirmar uso real com Jean): pessoas/
  funções → reunião pública/músicas → biblioteca → financeiro →
  governança/documentos → operação/sistema (contextos de
  `docs/UI-CATALOG.md`).
- Cada família migra lista + formulário + detalhe juntos, removendo
  emoji/inline/classes legadas daquela família; `AdminPanel`/
  `AdminPageHeader`/`AdminMetricCard` adotados ou substituídos pelos
  componentes-base — não os dois vocabulários.
- Sai quando: família sem classe legada nova e com checklist completo.

### Etapa 7 — Limpeza por fatias
- Remover CSS/componentes mortos só depois que nenhuma tela usa, com busca
  de referências e teste visual (candidatos: `admin-sidebar.css`/
  `AdminSidebar` se confirmado resíduo, aliases de token aposentados,
  docs históricos arquivados com apontamento).
- Sai quando: allowlist de legado zerada ou só com exceções datadas.

## 4. Guardas anti-regressão

Existentes no repo (conferidos em `f01bc95`):
- `scripts/validate-identity-tokens.mjs` — tokens/contraste de pares fixos
  (valores hardcoded no script; atualizar para ler os tokens reais).
- `npm run lint:design-system` (`scripts/validate-design-system.js`) —
  hex/inline em TSX.
- `npm run gate:responsive-admin` (`scripts/validate-admin-responsive.mjs`)
  — contrato textual do shell admin.
- `npm run test:visual-navigation` (`scripts/visual-navigation.mjs`) —
  header/home em viewports.
- `npm run gate:comp` (`scripts/comp-gate.mjs`) — contratos estruturais +
  gate visual opcional com sessão (`COMP_GATE_STORAGE_STATE`).
- CI `.github/workflows/test.yml`: testes obrigatórios; lint e type-check
  com `continue-on-error: true`; gates visuais/de design **não** rodam no
  CI hoje.

Propostas (graduais, sem big-bang):
1. CI passa a rodar `lint:design-system` e `gate:responsive-admin` sem
   piorar a linha de base (allowlist datada, só encolhe).
2. Validador de tokens lendo valores reais dos arquivos de token.
3. Lint de legado: emoji como ícone novo, `<svg>` fora do registro, hex
   novo fora de token, classe legada nova, inline visual novo.
4. Teste visual das rotas canônicas (Home, Quem Somos, notícias, Minha
   Área, admin/comunicação, uma lista+formulário admin) em 390×844,
   768×1024, 1440×900, light/dark — começar manual com screenshots no PR,
   automatizar quando houver sessão de teste estável.
5. Checklist de PR de tela obrigatório (`04-…`); sem screenshot mobile,
   PR de tela não fecha.
6. Inventário de migração atualizado na mesma PR que migra a tela.

## 5. Relação com as frentes já abertas

- Correção sem tela (permissão de escrita da publicação, mensagens de erro
  claras preservando o digitado): pode andar antes, sem esperar identidade.
- Exibição de autor pelo nome do perfil: regra/dado pode andar; ajuste
  visual no formulário nasce no padrão ou é só troca de texto.
- Fluxo de publicação (lista/formulário/prévia/página de notícias): nasce
  no padrão novo — é a tela-modelo (Etapa 3 + 5).
- Responsivo/E3: não remendar isolado; entra na Etapa 4 (e shell na 5),
  salvo correção mínima urgente marcada temporária.
