# QA — Ordenação administrativa do catálogo

## Entrega

A lista administrativa da Biblioteca mantém busca por título, autor e ISBN e
permite ordenar o catálogo por título, ISBN, quantidade de exemplares e data de
atualização, em ordem crescente ou decrescente. A RPC valida os campos aceitos,
confere `can_access_library_module('biblioteca')` e retorna a página junto com
a contagem total. A execução usa a sessão autenticada; a função não é concedida
ao papel `anon`.

## Evidências locais

- Migration `20261224170000_biblioteca_listagem_admin_ordenacao.sql` aplicada ao
  Supabase Docker local.
- `npm run db:local:test-rls`: aprovado; busca por ISBN, ordenação pelo total de
  cópias e rejeição de ordenação inválida confirmadas; chamada anônima negada.
- `npm run test`: 54 arquivos e 367 testes aprovados.
- `npm run type-check`: aprovado.
- `npm run qa:local:library-suite`: 22 comandos aprovados, incluindo smoke
  autenticado, consulta-only e volume de relatórios.
- Smoke da Biblioteca: 40 grupos aprovados; selecionou ordenação por quantidade
  de exemplares decrescente e confirmou URL e linhas renderizadas. Também
  confirmou 46 páginas administrativas redirecionadas sem sessão e 15 handlers
  administrativos respondendo HTTP 403.

Os comandos usaram somente o Supabase Docker local e o servidor temporário de QA
em `127.0.0.1:3519`, encerrado após a verificação. Nenhuma migration remota foi
aplicada.
