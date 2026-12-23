# Importação MARC em lote da Biblioteca GEEF

## Objetivo

Reutilizar o parser MARCXML/ISO 2709 da catalogação remota para importar até
500 registros por arquivo com revisão, deduplicação e gravação transacional.

## Fluxo

1. A rota valida `pode_biblioteca_consultar` antes de validar o corpo, para
   chamadas anônimas receberem 403 sem depender do formato da requisição.
2. O parser valida o arquivo de até 1 MB e recebe um limite explícito de 501
   registros; o registro extra detecta arquivos acima do máximo importável.
3. `validateMarcImportRecords` rejeita identidade repetida no lote pelo ISBN
   normalizado ou por título e autor em minúsculas.
4. A prévia verifica chaves do catálogo em grupos de 50 e só considera existente
   uma obra ligada ao catálogo. A interface mostra vinte registros por página.
5. O operador precisa navegar todas as páginas, marcar a confirmação e ter
   `pode_biblioteca_operar` para gravar.
6. A gravação usa o cliente autenticado e a RPC `library_import_catalog_marc`,
   que revalida permissão e deduplicação dentro de uma transação.

O parser conserva até vinte créditos por registro e mapeia os papéis MARC mais
comuns para as autoridades locais. Até cinquenta assuntos são mantidos na
prévia e vinculados como autoridades ativas pela RPC `library_import_catalog_marc`;
o primeiro assunto é principal e alimenta a categoria legada. A RPC reaproveita
`library_import_catalog_csv` por registro e só vincula assuntos se essa chamada
criar a obra, preservando obras existentes mesmo sob concorrência.

## Contrato e proteção

- O perfil de consulta pode visualizar a prévia, mas não recebe o controle de
  importação. A rota exige `pode_biblioteca_operar` ao gravar.
- O arquivo permanece em memória e não é persistido.
- A UI envia novamente o mesmo arquivo na confirmação; não confia em totais
  calculados pelo navegador. O servidor faz o parse e as validações de novo.
- A prévia é indicativa; concorrência entre operadores é resolvida pela RPC.
- Metadados locais de obras existentes não são sobrescritos.
- ISO 2709 mantém limite interno de 10.000 registros no parser e limite de 500
  na importação.

## Validação

Use `npm run qa:local:library-marc-import` com `dev:local:qa` ligado ao Supabase
local. O smoke cria e remove uma fixture sintética, verifica 403 anônimo, prévia,
confirmação e valores persistidos. `npm run db:local:test-marc-subjects` verifica
transação, vínculos de assuntos, principal único, duplicatas, RBAC na RPC e
preservação de obras existentes.
