# QA — Efeitos do corpo sobre foto, fatia 1 (conteúdo de uma seção)

Data: 26/12/2026. Base: `main` em `de26a19` (26 rotas migradas).
Pedido de Jean: aplicar no corpo das demais páginas os mesmos
efeitos sobre fotos da página Quem Somos (print de Escalas e
Agenda no celular como referência do que falta).

## O efeito, na origem

Corpo de Quem Somos = `EditorialStory`: cada seção é uma cena
full-bleed com foto da casa, véu uva/videira, brilho animado,
parallax de rolagem (`--parallax`), cartão de vidro claro/escuro
alternado, entrada suave por IntersectionObserver e pontos em
cascata. A regra de uso vivia em `components/content-page.tsx`
(2+ seções); telas de uma seção caíam em cartão claro sem foto.

## Escopo desta fatia — 9 telas

Estudos, Evangelização, Atendimento Fraterno, Participe, Doações,
Ao Vivo, Reunião Pública/Leitura, Participe/Doações e
Voluntariado passam a montar a cena única compacta. Já tinham
cenas: Quem Somos, Atividades, LGPD, Cookies, Privacidade (sem
mudança). Fora, documentado para fatias seguintes: Escalas,
Avisos, Notícias (listas), Reunião, Institucional, Estatuto,
Identidade Visual, Contato (glass próprio), Home, Livros,
Programação, Evangelho no Lar (especiais).

## Como foi feito (mesma base, sem variante)

- Regra única `>= 1` seção em `content-page.tsx`; herói amplo só
  com 2+ cenas, intro preservado no herói compacto.
- Cena única `story-scene--compacta`; rotação de fotos deslocada
  pelo slug (foto definitiva por tela na fatia de fotos).
- `styles/story-cenas.css` novo: altura compacta +
  `prefers-reduced-motion` (CSS) das cenas/herói, sem alterar
  regra existente. Importado no layout, padrão menu/cabeçalho.
- Testes de contrato em `tests/corpo-efeitos.test.ts`.

## Validação

- CI da PR (unitários/tipos/qualidade/CodeQL).
- Visual no celular de Jean após merge+deploy: uma tela de cena
  única (ex.: Estudos), Quem Somos inalterada, reduced-motion.
- Riscos: peso das fotos das cenas (otimizar na fatia de fotos),
  repetição das 4 fotos atuais, altura da cena compacta.
