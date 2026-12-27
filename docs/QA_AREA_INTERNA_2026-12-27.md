# QA — Área interna na base: Minha Área e Perfil (27/12/2026)

Print de Jean no celular (27/12/2026): "Precisa melhorar no próximo
corte a área interna" + "Limpar texto, dinamizar estatísticas para
não ficar apertado, não preciso ver tudo ao mesmo tempo" + "Eu
gostaria do efeito de carrossel onde pode ser 1 por vez, muda para
um tempo e depois muda".
E3 (mobile das telas internas) resolvido na origem, não remendo no
CSS antigo.

## O que muda

- **Base única:** `/minha-area` e `/perfil` entram em
  `lib/menu-icones.ts` e `lib/site-header-overlay.ts` — cabeçalho
  transparente + menu de ícones sobre foto discreta da casa
  (`sede`, foto real já usada em Contato; nenhuma foto nova, fundo
  descartado porque Jean escolheu foto de assunto nas telas
  funcionais da fatia 2). Sem abas de palavras, sem breadcrumb.
- **Texto limpo:** sai o parágrafo longo da Minha Área e os textos
  explicativos do Perfil (intro, "como funciona", dica). Título
  curto identifica a página; no Perfil, nome + e-mail + avatar no
  herói. Aviso LGPD dos formulários preservado.
- **Estatísticas em carrossel** (`lib/minha-area-resumo.ts`, regra
  pura): destaque só para indicador com número ou pendência, em
  carrossel de 1 cápsula larga por vez (rótulo inteiro), trocando
  sozinho a cada 4s (`CARROSSEL_INTERVALO_MS`) e girando nas
  pontas (`proximoIndice`); empréstimo vencido é pendência e vem
  primeiro. Um destaque só fica parado, sem controles. Controles
  de 44px: anterior/próximo, pontinhos de posição e
  pausar/retomar; pausa ao tocar/focar/segurar, no hover e com a
  aba oculta (`deveAvancarAutomatico`); `prefers-reduced-motion`
  desliga a troca automática e a animação (só navegação manual);
  `aria-live="off"`, item fora da vez fora da tabulação e
  `aria-hidden`, foco nunca roubado, setas do teclado navegam.
  Zerados recolhidos no expansível nativo "Ver todos os
  indicadores (N)" em grade larga — nenhum dado some. Tudo zerado
  (caso do print): uma linha calma "Nada pendente por aqui." +
  expansível, sem carrossel vazio. Cada cápsula leva à seção na
  própria página. Sem JS, o HTML inicial é a faixa de cápsulas +
  expansível; o carrossel (`[data-ativo]`) só liga após montar.
- **Menu rápido:** cápsulas tocáveis (44px) em faixa rolável, sem
  kicker/título. Seções em cartão de vidro opaco.
- CSS novo `styles/area-interna.css` só sob `.area-page--base` /
  `.profile-page--base`; desenho antigo em `globals.css` intocado
  (área do leitor e admin seguem como estão).

## Inventário da área interna do usuário (não admin)

- **Neste corte:** `/minha-area`, `/perfil` (mesmo shell serve).
- **Próximo corte:** `/leitor`, `/leitor/historico`,
  `/leitor/associacao`, `/biblioteca/leitor` — usam o mesmo
  vocabulário `area-*` antigo; entram reusando esta base e o
  resumo em carrossel, sem variante.
- Fora: admin (famílias próprias), músicas de palco/controle
  (desenho próprio já registrado), redirects.

## Testes

`tests/minha-area.test.ts` (regra dinâmica: tudo zerado, só número,
pendência primeiro, nada some; carrossel: intervalo de 4s, giro nas
pontas, automático só com 2+ sem pausa/reduced-motion, pausa ao
tocar/focar, pontinhos, aria-live desligado; rotas nas listas;
texto limpo; funções preservadas; 44px/foco/reduced-motion) + listas atualizadas
em `tests/menu-icones.test.ts` e `tests/site-header-overlay.test.ts`.
Sintaxe TSX conferida com esbuild; site não rodado localmente.

## Conferir após merge+deploy (celular)

Primeira tela da Minha Área sem rolagem para o essencial, carrossel
trocando a cada 4s e pausando ao tocar, cápsulas sem corte,
expansível abrindo, contraste do cabeçalho sobre a foto
da sede, Perfil com avatar e formulários usáveis com teclado aberto.
