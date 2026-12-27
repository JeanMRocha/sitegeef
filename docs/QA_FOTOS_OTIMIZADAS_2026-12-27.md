# QA — Otimização das fotos reais e editoriais — 27/12/2026

Pedido de Jean em 27/12/2026, a partir da verificação visual/mobile do
mesmo dia: fachada com 2,47 MB e salão com 2,21 MB contra ~130 KB das
geradas provisórias. Base: main `1e820a0`.

## Inventário

`public/images/` tem 27 fotos: 7 reais da casa (`geef/`, sem o prefixo
`gerada-`), 4 editoriais aprovadas (`editorial/`) e 16 geradas
provisórias já leves (97–167 KB, fora deste corte). Todas as 11 reais/
editoriais são fotos de herói pela fonte única `lib/hero-images.ts`;
algumas também são fundo de corpo/cena (`ListaSobreFoto`,
`EditorialStory`) e a fachada é o fundo do login. Maior uso real:
herói full-bleed no desktop e no celular — o mesmo teto das geradas,
1600px de largura.

## Regra aplicada (sem mudar o visual)

- Mesmo nome, caminho, formato JPEG, proporção e ponto focal: nenhuma
  tela muda de código.
- Largura máxima 1600px (nunca ampliar: editoriais de 1344px e ação de
  960px mantêm as dimensões, só recomprimem).
- JPEG progressivo, qualidade 82, otimizado.
- Orçamento de 320 KB por foto: se passar, a largura desce em degraus
  de 160px até caber — só a sede precisou (1600→1440px, foto com muito
  detalhe de rua/pedra).
- Comparação antes/depois lado a lado conferida em folha de contato
  (pacote local, fora do repo): sem diferença visível na escala de uso.
- Originais seguem no histórico do git; reverter é restaurar o arquivo.

## Antes/depois

| Arquivo | Onde é usada | Antes | Depois | Redução |
|---|---|---|---|---|
| `public/images/editorial/hero-casa.jpg` | Estatuto e Regras (herói + corpo) | 1344×756 · 621 KB | 1344×756 · 132 KB | −79% |
| `public/images/editorial/historia-estudo.jpg` | Livros e área do leitor (herói) | 1344×756 · 629 KB | 1344×756 · 133 KB | −79% |
| `public/images/editorial/missao-luz.jpg` | Identidade Visual (herói + corpo) | 1344×756 · 670 KB | 1344×756 · 136 KB | −80% |
| `public/images/editorial/valores-fraternidade.jpg` | Evangelho no Lar (herói) | 1344×756 · 621 KB | 1344×756 · 120 KB | −81% |
| `public/images/geef/acao-fraterna.jpg` | Notícias (herói + corpo), fallback Participe, cenas | 960×720 · 285 KB | 960×720 · 213 KB | −25% |
| `public/images/geef/geef-fachada-2026.jpg` | Home, login e fallback de slug (herói) | 4000×2252 · 2410 KB | 1600×901 · 234 KB | −90% |
| `public/images/geef/geef-salao-2026.jpg` | Escalas (herói + corpo), cenas | 4000×2252 · 2157 KB | 1600×901 · 223 KB | −90% |
| `public/images/geef/pioneiros-geef.jpg` | Institucional (herói + corpo), cenas | 2000×1352 · 697 KB | 1600×1082 · 274 KB | −61% |
| `public/images/geef/reuniao-luz.jpg` | Quem Somos (herói) | 2200×1650 · 572 KB | 1600×1200 · 210 KB | −63% |
| `public/images/geef/reuniao-noite.jpg` | Reunião Pública (herói + corpo), cenas | 3300×2475 · 985 KB | 1600×1200 · 191 KB | −81% |
| `public/images/geef/sede-geef.jpg` | Contato, Minha Área e Perfil (herói) | 2113×1594 · 868 KB | 1440×1086 · 320 KB | −63% |
| **Total (11 fotos)** | | **10.27 MB** | **2.13 MB** | **−79%** |

Observações: `acao-fraterna.jpg` cai só 25% porque já tinha 960px — o
peso era ruído de compressão, e ampliar pioraria. As editoriais caem
~80% sem mudar dimensão: estavam salvas com qualidade muito acima do
necessário para herói com véu por cima.

## Teste de regressão

`tests/fotos-peso.test.ts`: toda foto do `HERO_IMAGE_MAP` (reais,
editoriais e geradas) pesa no máximo 350 KB. Foto nova pesada reprova
no CI e é otimizada antes de entrar.

## Fora deste corte (decisão separada)

- `public/brand/logo-oficial-transparent.png` (4,01 MB),
  `public/favicon.png` (918 KB) e `public/brand/logo-oficial.jpg`
  (568 KB) estão fora de `public/images/` e não foram mexidos — são o
  próximo peso óbvio, mas logo/favicon pedem conferência própria
  (transparência, tamanhos de ícone).
- WebP/AVIF cortaria mais, mas troca formato/extensão e código —
  registrado como decisão separada, sem necessidade agora: o JPEG
  otimizado já fica na casa das geradas.

## Conferir após merge + deploy

Home e Quem Somos no celular e no desktop (foto do topo nítida, sem
artefato), Contato/Minha Área (sede em 1440px) e tempo de abertura da
primeira dobra em rede fraca.
