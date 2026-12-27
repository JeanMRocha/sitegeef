# QA — Dashboard admin e menu superior mobile (27/12/2026)

Pedido de Jean (print do celular): "Dashboard da área
administrativa e menu superior precisam de otimização mobile".
Refinamento no mesmo dia: "podemos fazer de ícones o menu assim
como mudou nos menus públicos. Com possibilidade de puxar pro
lado e ao clicar abrem-se os submenu de ícones também".

## O que muda

- **Menu superior (celular):** ícones no padrão dos públicos —
  cápsula de vidro + rótulo, grupo ativo aceso em uva, faixa que
  puxa para o lado com degradê indicando rolagem e grupo ativo
  trazido para a tela. Tocar num grupo abre o **submenu de
  ícones** em grade de vidro (rolável em grupo grande, ex.:
  Operação); Painel, sem submenu, navega direto. Fecha ao tocar
  fora ou Esc (foco volta ao botão). Some o verde/roxo chapado
  e o corte escondido. Avatar 44px, popover do perfil sem
  vazar da tela — print de Jean no mesmo dia (nome/e-mail e
  itens cortados à direita): a causa era `admin.css` ancorar
  o popover em `left: 0` do avatar até 1023px; a correção
  ancora à direita em toda essa faixa (a primeira versão
  deste pacote só cobria até 767px), largura limitada à tela
  descontando a safe-area, nome/e-mail longos quebrando
  dentro do cartão e rolagem interna em paisagem baixa.
- **Desktop:** mantém as abas de palavras atuais (já cabem),
  só alinhadas às cápsulas da base; menu de contexto idem.
- **Ícones:** registro único em `components/site-icons.tsx`.
  Os ícones dos grupos/subpáginas públicos foram extraídos de
  `components/menu-icones.tsx` sem mudança de desenho; os do
  admin entraram no mesmo registro. Sem emoji, sem conjunto
  paralelo.
- **Dashboard (Painel):** título curto, estatísticas no
  **carrossel compartilhado** da Minha Área (1 por vez a cada
  4s, destaque com número/pendência, zeros recolhidos em "Ver
  todos os indicadores", pausa ao tocar/focar, pontinhos,
  reduced-motion sem troca automática). Escala do mês sem
  publicar é pendência e aparece primeiro. Cada cápsula leva à
  área (Tarefeiros, Funções, Temas, Escalas). Mês atual, próxima
  reunião e escala viram linhas num cartão só, sem texto longo.
- **Variantes do Dashboard por área** (Geef, Tarefeiros):
  mesmos indicadores em carrossel. Perfil/Reunião: métricas
  fixas 2 por linha. Operação: mês/reunião em linhas.
- **Carrossel generalizado:** regra/componente/CSS saíram da
  Minha Área para `lib/carrossel-indicadores.ts`,
  `components/carrossel-indicadores.tsx` e
  `styles/carrossel-indicadores.css`; Minha Área virou casca
  fina com os mesmos textos/comportamento. Sem duplicação.

## Relação com pacotes vizinhos (ordem de abertura)

Base main `a3a239f`, mas este pacote **depende do
`pr-minha-area` mergeado antes** (generaliza arquivos que só
existem lá: `lib/minha-area-resumo.ts`,
`components/minha-area-resumo.tsx`, `styles/area-interna.css`,
`tests/minha-area.test.ts` e o import em `app/layout.tsx`).
Abrir depois dele, rebasando — sem conflito então.
Com `pr-login-admin`: único arquivo em comum é
`app/admin/layout.tsx` (aqui só +1 import de CSS; lá, a lógica
de sessão) — conflito trivial de rebase se abertos em paralelo.

## Fora deste corte (inventário)

Admin tem 242 páginas. Este corte é shell/menu + Dashboard.
Famílias próprias depois, na mesma base: Biblioteca (51),
Financeiro (18), Instituição (18), Reunião pública (18),
Documentos (15), Atendimento (13), Governança (11), Escalas
(9), Pessoas (9), APSE (8), Evangelização (8), Estudos (7),
Funções (6), Livraria (6), Comunicação (4) e demais menores.
CSS antigo de `admin.css` (abas verdes, cartões mini) fica até
o uso zerar nas famílias — limpeza em fatia própria.

## Conferir após merge+deploy (sem preview)

- Celular: menu de ícones puxando para o lado, grupo ativo
  visível ao entrar em área do fim da faixa (Sistema), popover
  de Operação rolando, Esc/tocar fora fechando.
- Popover do perfil (avatar): nome, e-mail e itens inteiros
  no celular e no tablet, inclusive em paisagem.
- Dashboard: carrossel trocando a cada 4s, pausa ao tocar,
  zeros no expansível, essencial na primeira tela.
- Desktop: abas de palavras e contexto como antes.
- Tema escuro: cápsulas e popover legíveis.
- Minha Área: carrossel igual ao aprovado (regressão da
  generalização).

Testes: `tests/admin-dashboard-mobile.test.ts` (novo) e
`tests/minha-area.test.ts` atualizado para a base
compartilhada. Sintaxe TSX conferida com esbuild e regra pura
executada em node; site não rodado localmente.
