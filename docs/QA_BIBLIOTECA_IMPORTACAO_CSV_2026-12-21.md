# Evidência local — importação CSV da Biblioteca

**Data:** 21/12/2026  
**Ambiente:** Next.js em `127.0.0.1:3501` e Supabase isolado em Docker (`.local-geef`).

## Fluxo autenticado

Com o usuário sintético `fixture-biblioteca`, o navegador headless abriu as duas telas administrativas e executou prévia seguida de importação:

- Bibliografia: a prévia classificou uma obra QA nova; a gravação retornou sucesso e criou uma obra no catálogo local.
- Exemplares: a prévia classificou um código novo; a gravação retornou sucesso e criou uma cópia para a obra QA existente.
- As duas páginas terminaram sem erros JavaScript. Consultas somente leitura ao banco confirmaram uma obra QA e um exemplar `QA-UI-IMPORT-002` gravados.
- Round-trip bibliográfico: um CSV no formato exportado pelo GEEF criou uma obra sintética com dois papéis autorais, tipo, coleção, idioma, série e DOI/OCLC. A exportação seguinte retornou HTTP 200 e preservou esses campos; os IDs locais enviados foram descartados.

O primeiro fluxo de importação de exemplar encontrou falha de identidade: a rota usava o cliente de serviço para chamar uma RPC que verifica `auth.uid()`. As duas rotas de gravação agora usam o cliente Supabase autenticado pelo cookie da sessão; o cliente de serviço permanece limitado às consultas da prévia. Ambos os fluxos foram repetidos com sucesso.

## Verificações

- `npm test`: 225 testes aprovados.
- `npm run type-check`: aprovado.
- `npm run build`: concluído; o lint reportou avisos preexistentes em outras áreas.
- `npm run db:local:reset`, `npm run db:local:import` e `npm run db:local:test-rls`: aprovados com migrations até `20261221470000`; os testes SQL cobrem inserção idempotente, preservação de metadados/códigos, bloqueio de perfil Livraria, rejeição de situação emprestado isolada e round-trip das autoridades.
- `npm run db:local:prepare` incluiu 87 migrations.

Os registros sintéticos criados no navegador foram removidos pelo reset limpo usado para validar as 87 migrations; o banco local atual contém novamente o snapshot de QA. As migrations de importação permanecem `prepared_local`; nenhuma escrita foi feita no Supabase remoto.
