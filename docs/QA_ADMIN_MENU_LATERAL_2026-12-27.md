# QA — Menu lateral do admin (27/12/2026)

Pedido de Jean: "podemos colocar o menu principal como aba
lateral... ao clicar fecha a barra e mostra a aba e no menu
superior abre os ícones semelhantes ao menu principal das
páginas públicas" + "logo e avatar precisam [ficar] pois fazem
parte de menus diferente: o ícone do Geef leva a home
administrativa e o perfil tem seus próprios botões e opções
onde podemos adicionar opções de sistema se for preciso para
reduzir o menu".

## Desenho

- **Celular:** aba fina na borda esquerda com os ícones dos 7
  grupos de trabalho (Painel, Geef, Tarefeiros, Reunião,
  Governança, Documentos, Operação), grupo ativo aceso.
  Tocar no botão Menu expande com rótulos sobre o conteúdo
  (véu; fecha ao tocar fora, Esc ou escolher). Escolher um
  grupo fecha a barra e o **submenu abre em ícones no topo**,
  faixa que puxa para o lado como nos públicos. Painel navega
  direto. Conteúdo deslocado pela aba (padding), nunca coberto
  de forma permanente; aba fora da borda do gesto de voltar
  por ser botão/link, sem gesto próprio.
- **Desktop (≥1024px):** lateral aberta fixa com rótulos,
  recolhível para a aba de ícones; submenu no topo nos dois
  casos, sem duplicar navegação. Decisão registrada.
- **Topo:** logo GEEF (home administrativa `/admin/painel`) +
  título da área + avatar. Menus diferentes, como ele disse.
- **Sistema no perfil:** os 9 itens de `contextMenus.sistema`
  (Início, Observabilidade, Erros, Supabase, LGPD, Fila,
  Migrações, Idiomas, Fix Usuários) entram no popover do
  avatar, com ícone do registro único. Mesma visibilidade de
  hoje: o shell não filtra área por permissão (quem não tem
  acesso ao admin nem entra); nenhuma rota/permissão muda.
  Rótulos do perfil sem emoji; idioma com ícone do registro.
- **Sem JS:** ícones da aba são links para a home de cada
  grupo e o submenu da área atual já vem renderizado.
- Acessibilidade: alvo 44px, foco visível e devolvido ao
  fechar (Esc/escolha), `aria-expanded`/`aria-current`,
  reduced-motion sem transição, safe-area na aba.

## Relação com a PR do Dashboard

Preparado sobre main `b9633d1` + pacote `pr-admin-dashboard`
(menu de ícones no topo + carrossel + popover do perfil):
este pacote **substitui o menu de ícones do topo** pela aba
lateral, mantendo Dashboard/carrossel/popover. Entrar depois
do merge daquela PR, ou como correção nela.

Arquivos em comum com o pacote Dashboard:
`components/admin/admin-header.tsx`,
`components/admin/admin-menu-icones.tsx` (vira só os ícones),
`components/admin/admin-context-menu.tsx` (vira o submenu em
ícones), `lib/admin-shell-navigation.ts`,
`styles/admin-mobile.css` (sai o CSS do menu do topo),
`tests/admin-dashboard-mobile.test.ts` (assertions do menu),
`app/admin/layout.tsx`.

**Alerta:** o `app/admin/layout.tsx` do pacote Dashboard é
anterior à correção de sessão da PR #54 e, subindo como está,
regride o login admin. O layout deste pacote parte da main
`b9633d1` (com `classificarSessaoAdmin`) e só acrescenta os
imports de CSS — usar esta versão.

`components/admin/admin-shell-tabs.tsx` fica sem uso no
header (desktop também usa a lateral); remoção em limpeza
própria, pois `scripts/comp-gate.mjs` ainda o referencia.

## Conferir após merge+deploy (sem preview)

Celular: aba não cobre conteúdo, expandir/fechar, submenu
de Operação puxando para o lado, Sistema no perfil, popover
sem vazar. Desktop: lateral aberta/recolhida e título.
Tema escuro nos dois.
