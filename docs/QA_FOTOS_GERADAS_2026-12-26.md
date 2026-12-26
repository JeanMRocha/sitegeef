# QA — Fotos geradas por assunto (provisórias)

Data: 26/12/2026. Pedido de Jean: "Pode fazer com fotos mais geradas
para o assunto para depois serem substituídas mas já darem o efeito
final". Base: `main` em `c87abdc` (fatia 1 de fotos + cenas do corpo).

## O que muda

As 15 telas que ainda repetiam foto ganham foto própria por assunto,
com **imagem gerada provisória** — não é foto da casa. São 13 imagens
(as três legais dividem uma), em `public/images/geef/gerada-*.jpg`,
1600×900, ~155–222 KB cada, 2,50 MB no total.

| Tela | Chave | Arquivo provisório | Assunto |
|---|---|---|---|
| `/reuniao-publica/avisos` | `avisos` | `gerada-avisos.jpg` | Quadro de avisos com cartões em branco |
| `/reuniao-publica/leitura` | `leitura` | `gerada-leitura.jpg` | Pessoa de costas lendo, estantes ao fundo |
| `/programacao` | `programacao` | `gerada-programacao.jpg` | Palestra vista da plateia |
| `/atividades` | `atividades` | `gerada-atividades.jpg` | Grupo em círculo de cadeiras |
| `/estudos` | `estudos` | `gerada-estudos.jpg` | Livros abertos e caderno na mesa |
| `/evangelizacao` | `evangelizacao` | `gerada-evangelizacao.jpg` | Sala infantil preparada, sem pessoas |
| `/atendimento-fraterno` | `atendimento-fraterno` | `gerada-atendimento-fraterno.jpg` | Duas poltronas, conversa acolhedora |
| `/participe` | `participe` | `gerada-participe.jpg` | Voluntários arrumando cadeiras |
| `/participe/doacoes` | `participe-doacoes` | `gerada-participe-doacoes.jpg` | Mãos organizando doações em caixas |
| `/participe/voluntariado` | `voluntariado` | `gerada-voluntariado.jpg` | Equipe preparando o salão |
| `/doacoes` | `doacoes` | `gerada-doacoes.jpg` | Entrega de cesta na porta de casa |
| `/ao-vivo` | `ao-vivo` | `gerada-ao-vivo.jpg` | Câmera em tripé transmitindo a reunião |
| `/lgpd`, `/cookies`, `/privacidade` | `legais` | `gerada-legais.jpg` | Pastas e arquivo organizados |

## Como está montado (base única)

- `lib/hero-images.ts` (fonte única): 13 chaves novas de assunto +
  mapa slug→chave das 14 telas de conteúdo. Avisos é tela direta e
  passa `image="avisos"`. Nenhuma tela guarda caminho de foto.
- **Substituição futura**: quando a foto real do Drive chegar, troca
  só o arquivo (ou o `src` da chave) — chave, mapa e telas não mudam.
  O nome `gerada-*` marca o que ainda é provisório.
- Estilo gerado coerente com a identidade (tons uva/videira, madeira,
  luz natural), sem texto legível, sem logo, sem rosto identificável
  em close (pessoas de costas/longe). Topo escuro (luminosidade média
  dos 18% superiores entre 7 e 65/255) para logo/menu brancos.

## Testes

`tests/hero-images.test.ts` atualizado: fatia 1 intacta (11 sem
repetição), 15 telas novas com 13 chaves (legais dividem), arquivos
`gerada-*.jpg` existentes, slug sem foto própria mantém regra
anterior, fallback `fachada` para desconhecido.

## Riscos / conferir no celular

- Imagem gerada pode ter detalhe estranho em zoom (mãos, objetos);
  conferir cada herói no celular após merge+deploy e regenerar a que
  incomodar — troca é só do arquivo.
- Tom roxo mais presente que nas fotos reais; se pesar, ajustar na
  substituição pelas fotos do Drive ou regenerar mais neutra.
- Não apresentar como foto da casa em nenhum texto; são ilustrações
  provisórias até a foto real.
