# QA — Fotos por tela, fatia 1 (2026-12-26)

Pedido de Jean: foto diferente para cada tela usando a mesma base,
incluindo as 4 fotos editoriais genéricas (aprovado em 26/12/2026:
"Preparar PR 1 com as editoriais também"). Levantamento completo em
`fotos-por-tela.md` (pasta local do assistente).

## O que muda

- Nova fonte única `lib/hero-images.ts`: mapa chave→arquivo+ponto
  focal (11 chaves), mapa slug→chave para telas de conteúdo e
  `resolveHeroImage` com a regra anterior preservada como fallback.
  `components/public-hero.tsx` e `components/content-page.tsx` leem
  daí; nenhum mapa local resta. Foto é dado por tela, sem variante.
- 11 telas com foto própria:
  - `/` Home — `fachada` (mantém; herói próprio no código, arquivo
    direto, sem mudança nesta fatia)
  - `/quem-somos` — `reuniao-luz` (real da casa, antes sem uso), foco 35%
  - `/reuniao-publica` — `reuniao-noite` (real, antes só em cena), foco 45%
  - `/noticias` — `acao` (mantém, vira dona), foco 28%
  - `/contato` — `sede` (mantém), foco 42%
  - `/institucional` — `pioneiros` (mantém), foco 24%
  - `/escalas` — `salao` (mantém, vira dona), foco 52%
  - `/biblioteca/livros` — `historia-estudo` (editorial: livro), foco 40%
  - `/identidade-visual` — `missao-luz` (editorial: videira), foco 30%
  - `/evangelho-no-lar` — `valores-fraternidade` (editorial: velas), foco 45%
  - `/estatuto-e-regras` — `hero-casa` (editorial: interior), foco 40%
- Demais 15 telas inalteradas (foto atual), aguardando foto nova da
  pasta Geef do Drive ou enviada por Jean. Editoriais são genéricas,
  não documentam a casa; trocam por foto real quando houver.

## Contraste (topo da foto atrás de logo/menu)

Medido no levantamento (luminosidade dos 18% superiores): risco alto
em `reuniao-luz` (193, topo muito claro — véu/cápsula da base devem
segurar; conferir no celular) e já conhecido em `pioneiros` (197,
validado). `reuniao-noite` e `acao` topo claro; editoriais topo
médio. Ponto focal é sugestão inicial, conferir vendo no ar.

## Testes

`tests/hero-images.test.ts`: arquivo existe para cada chave; 11
telas sem repetição de foto entre elas; telas diretas passam a chave
(aspas simples ou duplas — lição da PR #44); slug próprio resolve
pelo mapa; demais slugs inalterados; slug/chave desconhecidos caem
em `fachada` sem quebrar; PublicHero/ContentPage sem mapa local.

## Riscos e volta

- Sem arquivo novo: só código apontando para fotos já no repo.
- Reverter uma tela = voltar a chave/slug anterior; reverter a fatia
  = reverter o merge. Nenhuma tela perde foto: fallback é `fachada`.
- Validação visual no celular de Jean após merge+deploy (sem preview
  automático): Quem Somos e Reunião Pública primeiro (fotos novas no
  herói), depois as 4 editoriais.
- Peso: `fachada`/`salao` seguem 2,4/2,2 MB; otimizar é fatia à parte.
