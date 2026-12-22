# Evidência local — importação CSV da Biblioteca

**Data:** 21/12/2026  
**Ambiente:** Next.js em `127.0.0.1:3501` e Supabase isolado em Docker (`.local-geef`).

## Fluxo autenticado

Com o usuário sintético `fixture-biblioteca`, o navegador headless abriu as duas telas administrativas e executou prévia seguida de importação:

- Bibliografia: a prévia classificou uma obra QA nova; a gravação retornou sucesso e criou uma obra no catálogo local.
- Exemplares: a prévia classificou um código novo; a gravação retornou sucesso e criou uma cópia para a obra QA existente.
- As duas páginas terminaram sem erros JavaScript. Consultas somente leitura ao banco confirmaram uma obra QA e um exemplar `QA-UI-IMPORT-002` gravados.

O primeiro fluxo de importação de exemplar encontrou falha de identidade: a rota usava o cliente de serviço para chamar uma RPC que verifica `auth.uid()`. As duas rotas de gravação agora usam o cliente Supabase autenticado pelo cookie da sessão; o cliente de serviço permanece limitado às consultas da prévia. Ambos os fluxos foram repetidos com sucesso.

## Verificações

- `npm test`: 224 testes aprovados.
- `npm run type-check`: aprovado.
- `npm run build`: concluído; o lint reportou avisos preexistentes em outras áreas.
- `npm run db:local:reset`, `npm run db:local:import` e `npm run db:local:test-rls`: aprovados com migrations até `20261221460000`; o teste SQL cobre inserção idempotente, preservação de códigos existentes, bloqueio de perfil Livraria e rejeição de situação emprestado sem vínculo.

Os dados criados pelo teste de navegador são sintéticos e ficaram somente no Docker local. A migration de importação de exemplares continua `prepared_local`; nenhuma escrita foi feita no Supabase remoto.
