# QA — Menu fatia 2: foto de assunto nas telas que faltavam (26/12/2026)

Pedido: Jean aprovou preparar a fatia 2 do menu em 26/12/2026 e
decidiu, no mesmo dia, **foto de assunto** nas três telas, em vez
do menu nascendo com fundo que o pacote recomendava. Base: main
`f22c39b`. Fotos provisórias geradas no padrão aprovado na PR #48
(close de objeto, sem pessoas, casa simples, sem texto legível),
com folha de contato para aprovação de Jean antes de abrir a PR.

## Inventário (código, main f22c39b)
Fora da base, públicas: `/agenda` (slug especial, AgendaView),
`/biblioteca/livros/[id]` (content-hero próprio),
`/evangelho-no-lar/guia` (sessão guiada) e
`/reuniao-publica/live` (apresentação de slides).
Redirects sem tela: `/biblioteca` → `/biblioteca/livros`,
`/cadastro-tarefeiro` → `/minha-area#quer-ser-tarefeiro`.
Fora por decisão: músicas (ideia registrada, Jean: só registrar),
`/biblioteca/leitor` (alias da área do leitor), Minha Área/perfil e
admin (fatias próprias). `/reuniao-publica/live` é superfície de
apresentação/projeção, como músicas de palco: fica fora, registrada.

## Desenho — base completa, herói compacto
As três telas entram na mesma base das migradas: cabeçalho
transparente sobre a foto, menu de ícones no topo do herói, sem
abas de palavras e sem breadcrumb. Como são telas funcionais, o
herói é o compacto e, no celular, mais baixo que o das editoriais
(360–460px, regra em `styles/menu-icones.css`), para busca,
reserva e contador não descerem demais. A variante
`posicao="fundo"` do pacote anterior saiu: sem uso, sem código morto.

- `/agenda`: foto `gerada-agenda.jpg` (calendário de papel, caneta
  e caderno sobre mesa simples); título e período da semana no
  herói; barra de controles (semana, mês, busca) logo abaixo;
  nenhum grupo aceso (agenda não está em `lib/public-nav.ts`,
  como contato).
- `/biblioteca/livros/[id]`: foto `gerada-livro-detalhe.jpg`
  (livro de capa dura fechado com marcador de fita); título do
  livro, autor e ações (Ficha MODS XML, Voltar ao catálogo) no
  herói; rota dinâmica por prefixo nas duas listas-fonte
  (`PREFIXOS_MENU_ICONES` e `PREFIXOS_CABECALHO_SOBRE_FOTO`,
  sempre com "/" final); Biblioteca aceso. Capa, metadados e
  reserva intactos.
- `/evangelho-no-lar/guia`: foto `gerada-guia-evangelho.jpg`
  (mesa de sala com livro fechado e copo d'água, diferente da
  gerada do Evangelho no Lar); título e explicação no herói;
  Atividades aceso; contador, etapas e link de voltar intactos.

Chaves novas na fonte única `lib/hero-images.ts` (`agenda`,
`livro-detalhe`, `guia-evangelho`); foto real do Drive substitui
só o arquivo, como nas demais geradas provisórias.

## Testes
`tests/menu-icones.test.ts`: lista completa, prefixo dinâmico sem
casar rotas irmãs, herói compacto com a chave de cada tela, sem
variante "fundo", grupo aceso e funções preservadas.
`tests/site-header-overlay.test.ts`: as três rotas (e o prefixo do
detalhe) com cabeçalho sobre foto.
`tests/hero-images.test.ts`: chaves novas apontam para
`gerada-*.jpg` existentes e cada tela passa a sua chave.

## Riscos / validação
Site não rodado localmente; conferir no celular após merge+deploy:
contraste do cabeçalho/ícones sobre as três fotos (topo claro na
agenda), altura do herói compacto, barra da agenda e contador do
guia visíveis sem rolagem longa, popover do grupo. Reversível:
tirar a rota/prefixo das listas-fonte.
