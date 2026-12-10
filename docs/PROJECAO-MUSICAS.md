# Projeção de músicas

## Objetivo

A rota `/musicas/exibir` é uma tela de apresentação, não uma página comum. O conteúdo deve permanecer dentro da viewport, ocupar a área útil e manter leitura nítida em projetores e janelas com proporções diferentes.

## Decisões técnicas

- O quadro da projeção é fixo na viewport (`position: fixed`, `100vh`) para evitar mudanças de layout provocadas por barras de rolagem ou pela altura dinâmica do navegador.
- O cabeçalho mantém o título em destaque e o autor discreto. A marca GEEF aparece como marca d'água visível atrás da letra; os cards usam superfícies translúcidas para deixar a identidade aparecer sem reduzir o contraste do texto.
- A música permanece em uma única página. Uma coluna é usada em telas estreitas e para repertório de até duas partes; duas colunas atendem repertórios curtos e médios, e três ficam reservadas a repertórios longos em telas largas.
- Configurações visuais por título foram removidas. Todas as músicas usam o mesmo cálculo responsivo de coluna, escala e fonte.
- Cada coluna flui de forma independente. As partes permanecem em ordem e são agrupadas por uma partição dinâmica que estima as quebras de linha no tamanho de fonte atual e minimiza a diferença de altura entre colunas.
- Músicas com até quatro partes usam no máximo duas colunas para evitar colunas quase vazias.
- Rótulos redundantes no formato `Estrofe N` ficam ocultos porque o número grande do card já marca a posição. Títulos com significado próprio, como `Refrão final` e `Final`, continuam visíveis.
- Cada parte usa um card compacto com fundo sutil, número reduzido e profundidade feita com brilho interno e sombras curtas; a antiga linha divisória é removida. O card mantém contraste nos temas claro e escuro, sem inclinação ou animação que prejudique a leitura projetada.
- O ajuste inicial considera viewport e densidade do conteúdo. Os controles de fonte validam o cabeçalho e cada coluna contra a área visível antes de aceitar aumentos; a fonte para no maior tamanho que cabe sem cortar a letra.
- A revisão do catálogo deve ser feita em uma prévia local por música. A sessão pública ao vivo não deve ser alterada durante essa inspeção.
- A composição evita animações e transições na rota de projeção.
- A atualização da sessão ao vivo ocorre no máximo uma vez por minuto e só substitui o estado quando a música realmente mudou.

## Referências consultadas

- MDN, [CSS Container Queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries): dimensionar componentes pelo contêiner, em vez de depender apenas da viewport.
- MDN, [object-fit](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/object-fit): princípio de preservar proporção ao ajustar conteúdo a uma área.
- MDN, [Aspect-ratio](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Box_sizing/Aspect_ratios): reservar e controlar proporções para evitar mudanças de layout.
- MDN, [Responsive Design](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design): tipografia fluida e adaptação ao espaço disponível.
- W3C, [CSS Grid Layout](https://www.w3.org/TR/css-grid/): grade explícita e previsível para organizar conteúdo em duas dimensões.

## Validação mínima

Validar a rota em 1920×1080, 1366×768, 1280×720, 1024×600, 844×390 e 390×844. Para cada viewport, verificar:

1. Não existe overflow horizontal ou vertical.
2. O último bloco permanece dentro da viewport.
3. A ordem dos blocos permanece previsível.
4. O texto não sofre alternância visual depois da abertura.
5. Os comandos continuam acessíveis sem ocupar a área principal da música.
