# QA — Corpo fatia 3: glass próprio na base única (26/12/2026)

Pedido de Jean: aplicar no corpo das demais páginas os mesmos
efeitos sobre fotos de Quem Somos. Fatia 1 (#46) levou as cenas às
telas de conteúdo; fatia 2 (#49) criou `ListaSobreFoto` para as
listas. Esta fatia fecha as 5 telas de glass próprio.

## O que muda por tela

| Tela | Foto do corpo | Corpo |
|---|---|---|
| Reunião Pública | `reuniao-noite` | 6 áreas como cartão-link de vidro sobre a foto |
| Institucional | `pioneiros` | 5 cartões (FEB, REUNIR, CEU, GEEF, Compromisso) em grade |
| Estatuto e Regras | `hero-casa` | princípios/critérios/normas em coluna de leitura |
| Identidade Visual | `missao-luz` | descrição, letras/visual/composição, prévia da logo, uso/exemplos |
| Contato | `sede` | canais (mapa/telefone/e-mail/sociais) e formulário sobre a foto |

- Mesmo componente e mesmo cartão das fatias anteriores; nenhuma
  variante nova. `public-glass-grid`/`public-glass-tile` e
  `content-card--glass` saem dessas 5 telas (o CSS antigo em
  globals.css fica até o uso zerar no site inteiro — limpeza em
  fatia própria, sem apagar regra ainda usada fora daqui).
- Nenhum texto, dado ou link some: FEB, critérios/normas do banco,
  download da logo, mapa, telefone, e-mail e formulário intactos.
  Identidade perde as grades com estilo inline (grade da base).
- Contato: formulário dentro de cartão opaco da base — campo nunca
  fica sobre foto descoberta; canais em cartão opaco; sociais com
  alvo mínimo de 44px.

## Acessibilidade

- Contraste pelo vidro opaco (0,88/0,92), sem depender da foto;
  tema escuro com o mesmo vidro escuro da base.
- Cartão-link da Reunião é alvo inteiro (≥44px) com foco visível;
  links dentro de cartão já tinham 44px na base.
- `prefers-reduced-motion` desliga entrada/brilho; conteúdo nasce
  visível sem JS. Foto do corpo é decorativa (alt vazio).

## Riscos / conferir no celular após merge+deploy

- Mesma foto no herói e no corpo de propósito (continuidade);
  se pesar, foto própria do corpo entra pela fonte única.
- Contato: teclado aberto sobre a cena fixa — conferir rolagem
  até o botão Enviar e o mapa aberto dentro do cartão.
- Identidade: prévia da logo sobre cartão opaco; fundo xadrez da
  transparência não muda.
- Estatuto longo sobre foto fixa: mesma leitura da fatia 2.

## Testes

`tests/corpo-glass.test.ts`: as 5 montam a base com a foto delas,
sem glass próprio; links/dados/formulário preservados; 44px, foco
e reduced-motion da base. Sintaxe TSX conferida com esbuild;
site não rodado localmente — validação visual no celular de Jean.
