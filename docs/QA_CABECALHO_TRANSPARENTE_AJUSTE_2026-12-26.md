# QA — ajuste do cabeçalho transparente (feedback de Jean, 26/12/2026)

Base: `main` em `a1aec26` (merge da #41, já no ar). Só CSS + testes;
nenhum componente, rota ou conteúdo muda.

## Causa da diferença Home × Quem Somos (evidência no código)

- `components/site-header.tsx`: em `/` o `contextTabs` é `[]` (navegação
  rápida da Home mobile é o `HeroIconNav` dentro do herói); em
  `/quem-somos` o grupo "A Casa" (`lib/public-nav.ts`) preenche as abas
  (Início, Quem somos, Credibilidade, Estatuto, Marca).
- As abas só aparecem abaixo de 720px (`styles/site-header.css`:
  `@media (min-width: 720px)` oculta `.site-context-tabs`). No celular,
  Quem Somos ganhava uma segunda fileira dentro do cabeçalho — cabeçalho
  mais alto e diferente do da Home. No desktop as duas já eram iguais
  (fora o item ativo do menu).
- O herói é o mesmo componente/classe (`story-hero`) nas duas telas;
  não é ele a causa.

## Mudanças

1. **Mesmo cabeçalho nas duas telas (mobile):** as abas de contexto saem
   do fluxo do cabeçalho e viram barra flutuante semitransparente logo
   abaixo dele, só nas rotas opt-in. Navegação preservada (nada some) e
   sem duplicar a navegação da Home. Altura do cabeçalho volta a ser de
   uma fileira nas duas; o conteúdo do herói desce o espaço da barra
   quando ela existe (`:has(.site-context-tabs)`).
2. **Fundo ao rolar em largura total:** camada `::after` de `100vw`
   atrás do cabeçalho no estado rolado (claro e escuro); véu sobre a
   foto também em `100vw`. Some o conteúdo aparecendo nas laterais.
3. **Logo legível no escuro e sobre a foto:** sombra (`drop-shadow`)
   + vidro semitransparente mais presente atrás da marca, nos dois
   temas sobre a foto e no tema escuro também ao rolar; logo 40→42px
   no opt-in. Sem redesenhar a logo nem exigir variante clara.

## Consequências e riscos

- Só Home e Quem Somos; resto do site e admin intocados (tudo sob
  `.site-header--overlay`).
- Barra flutuante sobre a foto: conferir no celular se não cobre título
  do herói em telas baixas e se a rolagem horizontal das abas segue
  óbvia (affordance).
- `100vw` pode gerar rolagem horizontal se houver barra de rolagem
  clássica; conferir no desktop. Se aparecer, trocar por `100%` com
  cabeçalho em largura total e padding interno no container.
- Valores de sombra/vidro são de protótipo: Jean valida vendo, claro e
  escuro, topo e rolado, nas duas telas.

## Caminho de volta

Revert do merge (volta ao estado da #41) ou remover o bloco
"Ajuste 26/12/2026" do CSS. Sem dado envolvido.

## Validação

Sem preview automático (Vercel removida): abrir PR, CI verde, merge,
deploy pelo Coolify e conferir no ar — Home e Quem Somos, celular e
desktop, tema claro e escuro, topo e rolado. Testes:
`tests/site-header-overlay.test.ts` ganhou 4 casos do ajuste.
