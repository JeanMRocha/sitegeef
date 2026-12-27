# QA — Login compacto (26/12/2026)

Pedido de Jean com print do celular: "a tela de login está enorme.
Remover e esconder os textos para não ter Scroll".

## O que estava errado

- `/login` fora das listas-fonte: cabeçalho claro com abas de palavras
  (Início, A Casa, Reunião, Livros, Notícias) ocupando o topo.
- Cartão com título grande, lead longo do ecossistema, caixa
  "Privacidade no formulário" com texto e links, abas e só então o
  campo de e-mail — cortado no fim da primeira tela.
- Rodapé com texto longo + link do estatuto abaixo do formulário.

## Correção (mesma base das telas migradas)

- `/login` entra em `lib/menu-icones.ts` e `lib/site-header-overlay.ts`:
  cabeçalho transparente sobre a foto da fachada (que já era o fundo),
  sem abas de palavras; menu de ícones no topo da foto, acima do cartão
  (some no modo `popup=1` e no desktop, como nas demais telas).
- Lead removido do cartão (segue na descrição de metadata) e rodapé
  reduzido ao link do Estatuto e Regras de Participação.
- Caixa de privacidade vira uma linha no fim do formulário:
  "Privacidade · Ler política · Canal LGPD", com o texto longo
  escondido no detalhe expansível "Privacidade".
- Cartão compacto em `styles/login.css` (novo, só sob
  `.login-page--compacta`): título menor, espaçamentos curtos, abas e
  fechar com alvo de 44px, campos e botões de 48px, fonte do campo em
  16px (sem zoom automático no iOS), consentimentos do cadastro
  compactos mantendo o alvo de toque.
- `autoComplete`/`inputMode` nos campos, erro com `role="alert"`,
  abas com `type="button"` e `aria-pressed`, reduced-motion no botão
  Google.

## Nada some

Entrar/Cadastro, Google, e-mail/senha, nome completo, os quatro
consentimentos (termos, privacidade, e-mail, WhatsApp), links
Ler política / Canal LGPD / Estatuto, mensagens de erro e o fluxo
`next`/`popup` seguem iguais. Não havia recuperação de senha na tela
antes e nenhuma foi criada nesta fatia.

## Riscos / conferir após merge+deploy

- Primeira tela no celular de Jean: cabeçalho + ícones + cartão com
  abas, e-mail, senha e botões sem rolagem (cadastro, com nome e
  consentimentos, pode passar um pouco da dobra em tela baixa).
- Teclado aberto: o cartão sobe com a página; conferir que o campo
  focado não fica atrás do cabeçalho fixo.
- Contraste do menu de ícones e da logo sobre a fachada (foto já usada
  como fundo, com véu do cabeçalho sobre-foto).
- Tema escuro do cartão e da linha de privacidade.

Testes: `tests/login-compacto.test.ts` (novo) + listas atualizadas em
`tests/menu-icones.test.ts` e `tests/site-header-overlay.test.ts`.
Sintaxe TSX conferida com esbuild; site não rodado localmente.
