# QA — Interna fatia 2: gaveta + ícones + redistribuição (27/12/2026)

Prints de Jean em 27/12/2026 às 12h55–12h57 e pedido de
redistribuição aprovado ao escolher preparar as duas fatias.
Base: main `fa79bef`, dependente da fatia 1 (o teste do menu
lateral já espera `resolverSessaoAdmin` no layout).
**Base final é a main pós-#60 e pós-fatia 1** — atenção:
`components/admin/admin-header.tsx` também é tocado pela #60
(logo leve `-web`); ao abrir esta PR, partir da main atual e
manter o `src` da logo da #60.

## 1. Lateral escondida no celular (gaveta)

Antes: aba fixa de 3,5rem + `padding-left` permanente —
"menu lateral sempre exposto", conteúdo estreitado.
Agora: conteúdo com largura inteira; botão **Menu** no topo
(44px, junto de logo/título/avatar) abre a gaveta sobre o
conteúdo com véu; fecha ao escolher um item, tocar fora ou
Esc, com foco no botão Fechar ao abrir. Na gaveta, tocar num
grupo abre seus itens (44px, ícone + rótulo, ativo aceso);
Painel navega direto. Desktop mantém lateral aberta fixa,
recolhível, com os itens do grupo aberto. Sem JS, a lateral
volta a ser faixa visível (`<noscript>`) e os grupos seguem
alcançáveis pelos links.

## 2. Ícones desproporcionais

Causa: `GroupIcon`/`CalendarIcon` e outros antigos não tinham
tamanho padrão no registro único e eram chamados sem `size`
justamente em Tarefeiros/Reunião — SVG sem largura estourava
a cápsula. Correção na fonte: `IconShell` com `size = 20`
padrão, `IconeArea` passando size explícito e CSS travando o
renderizado (20px na lateral/topo, 18px em subitem/perfil).

## 3. Redistribuição (inventário grupo a grupo)

Lateral: 7 → **10 grupos** — Painel, Geef (12), Tarefeiros
(10), Reunião (8), **Biblioteca (2)**, **Financeiro (5)**,
Governança (6), Documentos (8), Operação (32 → **25**) e
**Sistema (9)**, que volta do perfil para grupo próprio.
Biblioteca leva Início + Empréstimos; Financeiro leva Início,
Plano de contas, Lançamentos, DRE e Patrimônio. Área
detectada pela rota nos prefixos novos (`/admin/biblioteca`,
`/admin/financeiro`, `/admin/patrimonio`).

**Nenhuma rota some:** 87 hrefs de submenu antes e depois
(conferido por script); só os rótulos "Biblioteca" e
"Financeiro" viram "Início" dentro do próprio grupo.
Livraria, Estudos, Comunicação, APSE etc. seguem em Operação.

**Topo só com o contexto que cabe:** no máximo 5 itens
(Início + ativo + primeiros, regra pura `itensDoTopo`), botão
**Mais** abre a gaveta no grupo com todos os itens. Painel
sem submenu — some o topo de outro grupo do print. Submenu
aninhado de músicas preservado. **Perfil só conta:** Perfil,
Minha área, Ver site, idioma/tema e Sair.

## Testes

- `tests/admin-menu-lateral.test.ts` atualizado: 10 grupos,
  área por rota, nenhuma rota some, topo ≤5 com ativo dentro,
  gaveta/botão Menu, perfil só conta.
- `tests/interna-fatia2.test.ts` (novo): tamanho padrão no
  registro, size explícito, CSS travando ícone, celular sem
  largura permanente, botão Mais.

## Conferir no celular após merge+deploy

Conteúdo em largura inteira; Menu abre a gaveta e fecha ao
escolher/fora/Esc; ícones todos do mesmo tamanho; Painel sem
ícones de outro grupo no topo; Biblioteca/Financeiro/Sistema
na gaveta; perfil só com conta.
