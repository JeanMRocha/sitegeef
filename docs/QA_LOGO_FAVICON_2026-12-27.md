# QA — Otimização de logo e favicon (27/12/2026)

Pedido de Jean em 27/12/2026, a partir do levantamento das fotos
otimizadas (#58): logo transparente 4,01 MB, favicon 918 KB e logo
JPG 568 KB fora de `public/images/`. Base: main `fa79bef`.

## Inventário (onde cada arquivo é usado)

| Arquivo | Dimensões | Peso | Uso |
|---|---|---|---|
| `public/brand/logo-oficial-transparent.png` | 3852×2212 | 4.008.137 B | Cabeçalho público (42px de altura), topo do admin (~131px), slide de abertura da reunião pública (até 544px de largura — maior exibição), músicas/exibição (~160px), prévia e **download** na Identidade Visual |
| `public/brand/logo-oficial.jpg` | 3852×3404 | 567.753 B | Prévia (máx. 170px de altura) e **download** na Identidade Visual; formulário de identidade no admin |
| `public/favicon.png` | 1254×1254 | 917.630 B | `app/layout.tsx`: icon, shortcut e apple — baixado inteiro por todo navegador |
| `public/favicon.ico` | 16×16 | 1.150 B | Pedido padrão do navegador; só tinha 16px |

Não há manifest/PWA nem apple-touch separado. Login não usa a logo.
Cabeçalhos e slide usam `next/image` (o otimizador já reduz na
entrega), mas a prévia da Identidade Visual é `<img>` comum e
baixava o arquivo inteiro, e o favicon também.

## Decisão registrada: exibição leve, download original

O download da Identidade Visual servia o mesmo arquivo da prévia.
Para não degradar o download da marca sem decisão, a exibição passa
a usar cópia leve (`-web`) e o download continua servindo o arquivo
original, sem redução:

- `lib/institution-brand.ts` ganha `logoSemFundoDownloadUrl` e
  `logoComFundoDownloadUrl`. No fallback, exibição é a cópia leve e
  download é o original. Logo enviada pelo admin continua sendo o
  mesmo arquivo para exibição e download, como antes.
- `components/brand-logo-disclosure.tsx` ganha `downloadSrc`
  opcional (prévia em `src`, baixar/abrir em `downloadSrc`).
- Cabeçalho público, topo do admin e slide apontam para a cópia leve.

## Regra de otimização

- Logo transparente web: 1200px de largura (maior exibição 544px,
  folga retina >2x), redução com alfa pré-multiplicado (os pixels
  transparentes do original são brancos e vazariam halo na redução
  comum), PNG quantizado 256 cores preservando transparência.
- Logo com fundo web: 769×680 (prévia de 170px, folga 4x), JPEG
  qualidade 85 progressivo.
- Favicon: mesmo caminho, 512×512 quantizado 256 cores (cobre
  navegador, apple-touch 180 e PWA 512). O fundo do original tinha
  um xadrez clarinho embutido; a quantização achatou para branco.
- Favicon.ico: regenerado com 16/32/48px a partir do mesmo desenho.
- O halo branco em volta da logo sobre fundo escuro já existe na
  arte original (conferido lado a lado) — não é da compressão e não
  foi redesenhado.

## Antes/depois

| Arquivo de exibição | Antes | Depois |
|---|---|---|
| Logo transparente | 3852×2212 · 4.008 KB | 1200×689 · 110 KB (−97%) |
| Logo com fundo | 3852×3404 · 568 KB | 769×680 · 71 KB (−87%) |
| Favicon PNG | 1254×1254 · 918 KB | 512×512 · 10 KB (−99%) |
| Favicon ICO | 16px · 1,1 KB | 16/32/48px · 6 KB |

Originais de download intactos no repo (4,01 MB e 568 KB) — peso de
repositório, não de navegação. Folha de contato antes/depois sobre
fundo claro e escuro conferida sem diferença visível no tamanho de
exibição.

## Teste

`tests/logo-favicon-peso.test.ts`: orçamento de peso dos arquivos de
exibição, contrato exibição leve × download original e cabeçalhos/
slide na cópia leve.

## Conferir após merge+deploy

- Cabeçalho público e topo do admin com a logo nítida, tema escuro.
- Identidade Visual: prévia leve, baixar continua trazendo o arquivo
  original grande.
- Aba do navegador e atalho no celular com o favicon novo.
- Slide de abertura da reunião pública e tela de músicas.
