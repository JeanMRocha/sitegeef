# QA — isolamento das fixtures da Biblioteca

## OPAC

`db:local:test-opac-visibility` agora gera um identificador aleatório por
execução nos títulos e na busca. Isso impede que obras sintéticas persistidas
por testes anteriores com o mesmo prefixo alterem a contagem do caso atual.

Verificação: `npm run db:local:test-opac-visibility` passou no Docker local,
incluindo visibilidade, destaque, total, paginação e separação de permissões.

## Relatório de inventário

`db:local:test-report-inventory` agora usa uma data sintética distante e
aleatória. A agregação do relatório não mistura sessões antigas com a sessão
criada pelo próprio caso.

Verificação: `npm run db:local:test-report-inventory` passou no Docker local,
incluindo totais por resultado, período invertido e negação ao perfil Leitura.

As duas correções preservam o conteúdo que já existe no banco QA; os próprios
registros criados por cada teste continuam dentro de transações revertidas.
