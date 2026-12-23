# QA local integrado — Biblioteca GEEF

> Este registro preserva uma execução anterior de 41 comandos. A evidência
> integrada atualizada está em
> [`QA_BIBLIOTECA_SUITE_COMPLETA_2026-12-23.md`](QA_BIBLIOTECA_SUITE_COMPLETA_2026-12-23.md):
> 44/44 comandos, 816 testes e 55 grupos de smoke em 23/12/2026.

**Data:** 23/12/2026
**Ambiente:** Supabase PostgreSQL local em Docker, fixture sanitizada e Next.js QA em `127.0.0.1:3501`.

## Execução

O banco foi preparado e reconstruído no workdir isolado `.local-geef/`, com as
migrations locais, e recebeu o snapshot sanitizado e as contas sintéticas. A
suíte executou `npm run qa:local:library-suite` sem acesso ao Supabase remoto.

## Resultado

- 41/41 comandos da suíte concluídos com sucesso.
- 71 arquivos Vitest e 500 testes aprovados na validação atual após a inclusão
  do limitador distribuído e da origem canônica dos feeds públicos.
- `npm run type-check` aprovado.
- `npm run build` aprovado após a inclusão da RPC e da rota distribuída;
  gerou as 57 páginas estáticas e os assets standalone. Permanecem avisos de
  lint preexistentes sobre estilos inline e cores literais; não houve falha
  de compilação.
- `npm run build` aprovado, com geração das 57 páginas estáticas e sincronização
  de assets standalone. A revisão corrigiu 24 alinhamentos `start/end` no CSS
  global e a recompilação não reportou avisos Autoprefixer. Permanecem avisos
  de lint sobre estilos inline e cores literais em páginas do ERP; não houve
  erro de compilação.
- O smoke do módulo navegou fluxos autenticados da Biblioteca, Livraria,
  Financeiro e área do leitor; confirmou 51 páginas administrativas protegidas
  contra sessão anônima e 21 handlers de API com HTTP 403.
- A verificação de importação MARC cobriu prévia, confirmação, autores e papéis,
  dois assuntos controlados, assunto principal, gravação transacional e RBAC.
- O perfil de consulta acessou a prévia MARC, sem permissão para importar ou
  alterar o acervo. O teste SQL também negou chamada direta à RPC sem permissão
  de operação.
- Os testes de concorrência de aquisições, reservas e códigos de exemplar
  passaram; a suíte também cobriu circulação, inventário, OPAC, relatórios,
  intercâmbio, Storage, exportações e integração financeira.
- A configuração de `next/image` foi validada com allowlist de hosts HTTPS para
  capas. A home pública servida na porta 3500 carregou CSS e JavaScript, com
  cabeçalho, tipografia e cartões aplicados no navegador automatizado.
- A emissão de URLs assinadas foi testada com 32 chamadas PostgreSQL paralelas:
  20 permitidas e 12 bloqueadas. A suíte verifica RBAC da RPC, expiração da
  janela, isolamento entre clientes e falha fechada da rota quando o
  limitador não responde.

O smoke autenticado informa `Smoke Biblioteca aprovado: 51 grupos de
verificação`. O smoke de relatórios verificou resumo 200/205, listagem paginada
25 + 25/205, CSV integral 205/205, filtro de atrasados 2/2 e viewport móvel de
390 px sem overflow.

## Limites

Esta execução comprova o checkout e o Supabase local. Não comprova implantação
de migrations, configuração de Storage/RLS no projeto remoto nem aceite
financeiro institucional.
