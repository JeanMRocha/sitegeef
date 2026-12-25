# Especificação — cabeçalho transparente/semitransparente sobre a foto

> Proposta local para aprovação de Jean. Nada escrito no GitHub.
> Base: `main` em `f01bc9565a01d2c5f548f3181435c48e62264522` (`f01bc95`).
> A versão que iria para o documento único está na seção 9 de
> `01-identidade-visual-rascunho.md`; este arquivo é o detalhamento
> operacional do protótipo (comportamento, aceite, validação).

## 1. Problema e objetivo

Hoje, mesmo na Home e em Quem Somos, o cabeçalho é uma faixa separada acima
da foto. Jean pediu (25/12/2026): cabeçalho transparente/semitransparente
sobre a foto, para a imagem subir e integrar, elevar a tela e reduzir
rolagem. Prototipar nas telas de referência antes de replicar.

## 2. Estado atual conferido no código (`f01bc95`)

- `components/site-header.tsx`: `SiteHeader` com marca (logo
  `/brand/logo-oficial-transparent.png`, 360×156), navegação primária com
  dropdowns por grupo (a partir de 720px), ações à direita
  (`SiteHeaderActions`: idioma/tema/usuário), e abas de contexto roláveis
  no mobile. Não renderiza em `/admin` (admin tem shell próprio).
- `styles/site-header.css:3-21`: `position: sticky; top: 0; z-index: 100`,
  fundo `rgba(250,248,245,0.86)` + `backdrop-filter: blur(14px)`, borda
  inferior `1px solid var(--border)`, `margin-bottom: 1.5rem`,
  transição de fundo/borda 200ms. Dark: `rgba(17,16,15,0.86)`.
  Ou seja: já é semitransparente com blur, mas **fora** da foto e ocupando
  fluxo + margem — na prática, a faixa opaca que Jean apontou.
- Herói compensa a margem com `margin-top: -1.5rem`
  (`styles/globals.css:6638-6649`), mas começa abaixo do cabeçalho.
  Alturas: linha do cabeçalho `min-height: 46px`, logo 40px (36px em
  720–960px), padding vertical 0.45rem; no mobile somam as abas de
  contexto (~0.79rem + padding). Herói Home
  `clamp(480px, 74vh, 660px)`, editorial `clamp(410px, 64vh, 590px)`.
- Dropdowns já são sólidos legíveis (branco/`#24201e`, raio 14px, sombra,
  animação 140ms) e menu do usuário idem (raio 18px) — reaproveitar.
- Na Home mobile coexistem duas navegações: abas de contexto do cabeçalho
  (na Home, `contextTabs` é vazio — `site-header.tsx`, ramo `pathname !==
  "/"`) e `HeroIconNav` dentro do herói (<720px). Em Quem Somos mobile,
  há abas de contexto no cabeçalho e nenhum `HeroIconNav`. O protótipo
  precisa tratar os dois casos sem duplicar nem perder navegação.

## 3. Comportamento especificado

### 3.1 Estados

| Estado | Quando | Aparência |
|---|---|---|
| **Sobre-foto** | topo da tela com herói fotográfico (Home, Quem Somos no protótipo) | fundo transparente ou vidro leve; sem borda; logo/links/ações em branco quente; véu degradê no topo da foto |
| **Rolado** | rolagem passou do limiar / cabeçalho saiu da foto | fundo papel quente `rgba(250,248,245,.86)` blur 14px (dark `rgba(17,16,15,.86)`), borda inferior, cores de interface atuais |
| **Sem-foto** | tela sem herói fotográfico | nasce em "rolado" (com fundo), nunca transparente sobre papel |
| **Menu aberto** | dropdown/menu do usuário/popover aberto | painel sólido/glass claro legível; se aberto no topo, cabeçalho pode ganhar fundo para sustentar |

Regras dos estados:
- Altura do cabeçalho **igual** nos estados (sem salto de layout); só
  fundo, borda e cor de texto/ícone transitam (~200ms, como hoje).
- Limiar de rolagem: valor de protótipo a validar, não fato atual.
  Sugestão para testar: fundo entra quando a rolagem passa de ~24px ou
  quando o fim do herói se aproxima do cabeçalho — o que der leitura
  melhor sem piscar em rolagem curta. Registrar o valor escolhido no
  documento ao aprovar.
- Voltar ao topo restaura sobre-foto; rolagem rápida não pisca (sem
  oscilação no limiar: histerese pequena ou transição suave resolve).
- Âncoras: `scroll-margin-top` = altura do cabeçalho + respiro, para
  destino de âncora não parar atrás do cabeçalho sobreposto.
- `prefers-reduced-motion`: troca de estado instantânea, sem transição.

### 3.2 Foto sobe, conteúdo eleva, menos rolagem

- A foto do herói encosta no topo da viewport; some a faixa do cabeçalho
  no fluxo e a margem de 1.5rem entre cabeçalho e foto.
- O conteúdo do herói (título, motto, ícones, carrossel) recebe
  `padding-top` = altura do cabeçalho + área segura + respiro, para nada
  ficar atrás do cabeçalho nem colado nele.
- Não basta sobrepor: conferir se a altura total do herói pode baixar na
  mesma medida do ganho, para a primeira dobra mostrar mais do que hoje
  (mosaico/cenas aparecendo antes). Medir antes/depois em 390×844 e
  1440×900: onde termina o herói e o que aparece na primeira dobra.
- Ponto focal da foto pode precisar de ajuste fino com a foto subindo
  (fachada `center 30%` hoje): conferir rosto/placa/assunto atrás do
  cabeçalho nos viewports de teste.

### 3.3 Degradê de contraste (véu de topo)

- Véu descendente sobre a foto, atrás do cabeçalho, somado ao overlay que
  o herói já tem (`globals.css:6667-6673`): escuro uva/preto quente no
  topo, abrindo para transparente antes do título. Intensidade é valor de
  protótipo: começar perto do que o overlay já usa no topo
  (`rgba(18,8,14,.25)`) e subir só até logo/menu lerem no pior trecho.
- Conferir nas fotos reais das duas telas (fachada no herói; em Quem
  Somos também as cenas ao rolar sob o cabeçalho já com fundo) e, antes de
  replicar, nas 5 fotos do mapa do `PublicHero` (fachada, salão,
  pioneiros, ação, sede), trecho mais claro atrás do cabeçalho.
- Critério: texto de menu/ações ≥4.5:1 no pior trecho; logo reconhecível
  sem esforço. Se reprovar: véu mais forte no topo → vidro atrás da marca
  → variante clara do logo se existir e Jean aprovar. Não redesenhar logo
  em PR de tela.
- Light/dark: sobre foto, mesmo tratamento claro; rolado, cada tema com
  seu fundo atual. Foco visível e estado ativo legíveis nos dois estados.

### 3.4 Menu mobile e área segura

- Mobile (<720px): marca + ações; abas de contexto integradas ao estado
  sobre-foto (texto claro, indicador ativo claro) e ao estado rolado
  (cores atuais). Faixa rolável com affordance (gradiente/sombra de borda)
  e aba ativa visível ao abrir a tela — sem isso, repete o problema do E3.
- Home mobile: `HeroIconNav` continua sendo a navegação rápida do herói;
  cabeçalho não ganha abas duplicadas. Quem Somos mobile: abas de
  contexto seguem no cabeçalho. Decisão final registrada no protótipo.
- Alvos de toque ≥44×44px (hoje: botão do usuário 34px, toggles 2.3rem
  ≈37px em `site-header.css` — corrigir no protótipo ou registrar exceção
  consciente; não piorar).
- Área segura: `padding-top: env(safe-area-inset-top, 0px)` no cabeçalho
  sobreposto e respiro equivalente no herói; conferir em aparelho com
  notch/barra gestual e com barra do navegador móvel aparecendo/sumindo
  (altura do herói em `vh` hoje — avaliar `svh/dvh` no protótipo para não
  pular ao rolar no celular; decisão registrada, não presumida).
- Teclado: dropdown/menu fecham com Escape e clique fora (já existe),
  foco visível nos dois estados, ordem de tabulação inalterada.

### 3.5 Implementação — caminhos a prototipar (decisão na PR, não aqui)

Sem prescrever código nesta proposta, os caminhos naturais a testar:
(a) cabeçalho `fixed` + respiro no herói, só nas rotas com herói;
(b) `sticky` com margem negativa equivalente à própria altura.
Critérios de escolha: sem CLS, âncora correta, menu/popover acima de tudo
(z-index: cabeçalho 100, dropdown 3000, popover do herói 4000 hoje),
comportamento ao rolar no mobile, e facilidade de ligar/desligar por rota
(opt-in das telas migradas, padrão antigo nas demais até migrar).
Tokens novos, se criados (ex.: altura do cabeçalho, véu de topo, cor
sobre-foto), entram nos arquivos de token com nome semântico — valores
finais só depois do protótipo aprovado; nenhum valor novo é fato ainda.

## 4. Como prototipar e validar (antes de replicar)

1. PR pequena, só Home + Quem Somos, opt-in por rota; resto do site
   intocado. Sem mudar navegação, conteúdo ou foto além do ponto focal
   se necessário e registrado.
2. Matriz de conferência (screenshots antes/depois):
   - Telas: Home, Quem Somos.
   - Viewports: 390×844, 768×1024, 1440×900.
   - Estados: topo sobre-foto, rolado, menu/dropdown aberto, menu do
     usuário aberto, abas mobile (Quem Somos), `HeroIconNav` aberto (Home).
   - Temas: light e dark. Movimento reduzido ligado em pelo menos um passe.
3. Medições: altura recuperada na primeira dobra; contraste no pior
   trecho atrás do cabeçalho; overflow horizontal; CLS do herói; alvos
   de toque do cabeçalho.
4. Gates existentes executados e citados no PR (ver plano de migração):
   testes, lint, `lint:design-system`, gate responsivo quando aplicável,
   validação visual de navegação se rodável no ambiente.
5. Aprovação de Jean sobre os screenshots antes de replicar para públicas
   compactas; replicação entra no plano gradual, tela a tela, nunca em
   massa sem conferência por foto.

## 5. Critérios de aceite

- [ ] Foto encosta no topo; sem faixa opaca separada nem margem entre
      cabeçalho e foto, nos três viewports, nas duas telas.
- [ ] Logo, menu, ações e abas legíveis sobre a foto (contraste medido no
      pior trecho), light e dark.
- [ ] Fundo ao rolar entra sem salto/piscada; voltar ao topo restaura;
      âncora não para atrás do cabeçalho.
- [ ] Dropdown, menu do usuário, abas mobile e `HeroIconNav` funcionam
      por toque e teclado; Escape fecha; foco visível nos dois estados.
- [ ] Primeira dobra mostra igual ou mais conteúdo que hoje (medido);
      título/motto/ícones/carrossel sem sobreposição do cabeçalho.
- [ ] Sem overflow horizontal; sem CLS visível; movimento reduzido ok.
- [ ] Telas sem herói e admin inalterados.
- [ ] Screenshots aprovados por Jean; valores finais (limiar, véu, altura)
      registrados no documento de identidade na mesma PR.

## 6. Riscos e lacunas

- Não conferido visualmente ao vivo nesta etapa (só código): legibilidade
  real do logo transparente sobre a fachada, trecho claro atrás do
  cabeçalho e comportamento da barra do navegador móvel só o protótipo
  mostra.
- Logo é PNG transparente único; não sei se existe variante clara aprovada
  — pergunta para Jean se o véu não resolver.
- `100vh`/clamp do herói pode pular no mobile com barra do navegador;
  `svh/dvh` é hipótese de protótipo, não fato.
- Cabeçalho sobreposto afeta qualquer tela com herói que o adote: por
  isso opt-in por rota e replicação só após aprovação nas referências.
