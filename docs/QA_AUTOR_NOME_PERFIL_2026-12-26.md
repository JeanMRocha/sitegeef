# QA — Autor pelo nome do perfil (E5) — 26/12/2026

## Causa

O select de Autor já exibia `pessoas.nome`; o problema era o dado e a falta
de sincronização:

- Os scripts de sincronização (`scripts/sync-usuarios-pessoas.mjs` e
  `scripts/fix-usuarios-pessoas.mjs`) liam `user_metadata.nome`, mas o
  Google grava o nome em `full_name`/`name`. Sem encontrar, caíam no
  prefixo do e-mail — origem provável de `app.jmr` e `contatogeef`
  gravados como nome.
- O login (callback OAuth) não sincronizava o nome do perfil para
  `pessoas.nome`.
- Editar o nome no perfil atualizava o provedor e `profiles`, mas não
  `pessoas.nome` — as telas divergiam.

## Mudança (sem nome fixo, sem migration)

- `lib/pessoa-nome.ts` (novo): regras puras — nome do provedor
  (`full_name`/`name`/`nome`), detecção de nome automático (vazio ou
  prefixo do e-mail), precedência e exibição com sinalização de perfil
  incompleto.
- `lib/auth/sync-pessoa-nome.ts` (novo): sincronização no login só quando
  o cadastro ainda não tem nome de verdade; gravação do nome manual.
- `app/auth/callback/route.ts`: sincroniza após o login permitido,
  best-effort (falha não bloqueia o login).
- `app/login/actions.ts` (`updateProfile`): nome editado manualmente
  grava também em `pessoas.nome` (fonte única).
- Comunicação: select de Autor e "Por …" usam `nomeExibicaoAutor`;
  sem nome de verdade aparece "Perfil incompleto (sem nome cadastrado)"
  em vez do prefixo. Repositório passa a trazer `email` junto.
- Scripts de sincronização leem `full_name`/`name` e não derivam mais
  nome do prefixo (sem nome do perfil, gravam `null`).

Precedência: nome manual (tela de pessoas/perfil) > nome do perfil
Google > nunca prefixo do e-mail.

## Correção dos dados atuais

Sem migration e sem nome fixo: no próximo login Google de cada conta, o
nome do perfil preenche `pessoas.nome` (hoje é prefixo, então a regra
permite). Alternativa imediata: editar o nome na tela de pessoas do
admin (`updatePessoa` já permite) ou no perfil. A notícia dos 99 anos
passa a exibir o autor pelo nome assim que o cadastro for corrigido,
porque a exibição lê `pessoas.nome` na hora.

## Teste

- `tests/pessoa-nome.test.ts`: nome do provedor, prefixo como automático,
  sincroniza só sem nome de verdade, nome manual nunca sobrescrito,
  renomear muda a exibição, fallback sinaliza perfil incompleto.
- Validação manual pós-deploy: login com as duas contas e conferir o
  select de Autor; renomear na tela de pessoas e conferir select,
  detalhe da publicação e lista de usuários.

## Risco e volta

Risco baixo: sincronização é best-effort e só escreve sobre nome
automático. Volta: reverter a PR; nenhum dado é apagado (nomes já
sincronizados permanecem, o que é o comportamento desejado).
