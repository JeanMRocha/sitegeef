# QA — Área do leitor na base + Programação mobile — 27/12/2026

Pedido de Jean em 27/12/2026, a partir da verificação visual/mobile
do mesmo dia. Base: main `fcd892c`.

## Área do leitor

- `/leitor`, `/leitor/historico`, `/leitor/associacao` e o alias
  `/biblioteca/leitor` (reexporta `/leitor`) entram nas listas-fonte
  `lib/menu-icones.ts` e `lib/site-header-overlay.ts`: cabeçalho
  transparente sobre foto, menu de ícones, sem abas de palavras nem
  breadcrumb — mesma base da Minha Área (#53).
- Foto de assunto: `historia-estudo` (editorial de livro já aprovada
  e usada em Livros), sem foto nova. Título curto, sem parágrafo
  longo e sem emoji no título.
- Estatísticas no carrossel compartilhado
  (`components/carrossel-indicadores.tsx`): vencido e multa pendente
  são pendência e vêm primeiro; 1 cápsula por vez a cada 4s, zeros
  recolhidos, pausa ao tocar/focar, reduced-motion sem troca
  automática, sem JS faixa + expansível.
- Ordem do corpo: empréstimos (com vencimento e renovar), reservas
  e só depois multas — o essencial sobe para a primeira dobra.
  Listas em `.lista-cartao` (vidro da base); histórico deixa de ser
  tabela `admin-table` e vira cartões, sem perder dado nem
  paginação. Associação/carteirinha e imprimir intactos.
- Nenhuma permissão muda: mesmos redirects de login, mesma RPC e
  mesmas actions (renovar, cancelar reserva).

## Programação mobile

- Conferido no código: a sequência já empilhava abaixo de 600px em
  `globals.css`; o espremer restante era entre 601–719px (4 colunas
  apertadas) e o breakpoint destoava da base (720px).
- Decisão registrada: **empilhado** no celular (todos os 8 passos
  visíveis, sem JS, sem esconder passo em carrossel), 4×2 em tablet
  (720–1023px), 8 em linha só no desktop. Regras em
  `styles/programacao-mobile.css`, importado depois de `globals.css`.
- Passo com `min-height: 44px`, rótulo inteiro
  (`overflow-wrap: anywhere`), conector vertical preservado.
- Ícone de música da sequência passa ao registro único
  `components/site-icons.tsx` (`MusicIcon`), sem conjunto paralelo.

## Acessibilidade

Alvos de 44px nas ações do leitor e nos passos, foco visível,
`aria-label` nas navegações, `role="alert"` nos estados de erro,
reduced-motion respeitado, conteúdo visível sem JS.

## Conferir após merge + deploy (celular)

1. `/leitor` logado: primeira dobra com herói, carrossel e
   empréstimo/vencimento; renovar e cancelar reserva funcionando.
2. Histórico e associação: cartões legíveis, paginação e imprimir.
3. `/programacao` em ~360px e em tablet: passos legíveis, rótulo
   inteiro, sem rolagem horizontal.
4. Contraste do cabeçalho sobre a foto `historia-estudo`.
