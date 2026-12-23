# Handoff de continuação — módulo Biblioteca GEEF

## Estado do objetivo

O objetivo de concluir a implementação adaptada do módulo Biblioteca está
pausado a pedido do usuário. Retomar este documento antes de iniciar novas
alterações. Manter commits pequenos por etapa e preservar mudanças não
relacionadas.

## Última etapa concluída

- As telas de configuração usam abas por área: cinco abas da Biblioteca e
  separação financeira entre Biblioteca e Livraria; Multas e Aquisições ficam
  em abas próprias na configuração financeira da Biblioteca.
- A documentação esclarece que edição requer autenticação e permissão do
  módulo. Contas contábeis não são presumidas; padrões de circulação precisam
  ser confirmados ou substituídos pelo administrador.
- A migration map local inclui as migrations CQL 264 e 265.
- Commit mais recente: `dbe3934 docs(biblioteca): esclarecer valores iniciais de circulacao`.
- Commit deste handoff: `2b2c0b4 docs(biblioteca): criar handoff de retomada`.
- Branch no checkpoint: `main`, sem alterações pendentes, 1 commit à frente de
  `origin/main`.

## Banco local e evidências

- Docker local `supabase_db_geef-biblioteca-local` recuperado do backup local
  `geef-local-20261223T120956Z.dump`; 150 tabelas públicas presentes.
- Migrations `20261225070000`, `20261225090000` e `20261225100000` aplicadas
  localmente. O teste `npm run db:local:test-opac-cql` passou, incluindo a
  verificação de que `anon` não executa a RPC CQL.
- Backup pós-recuperação criado em `.local-geef/backups/`
  (`geef-local-20261223T232738Z.dump`); verificação SHA-256 e
  `db:local:backup:restore-check` passaram com 150 tabelas públicas.
- O dump fica em diretório ignorado pelo Git. Ao retomar, confirmar se o Docker
  local ainda está ativo e consultar sua contagem de tabelas antes de qualquer
  reset ou importação.
- Não houve acesso ou escrita no Supabase remoto nesta etapa.

## Próximo checkpoint recomendado

1. Ler `docs/ARQUITETURA_MODULOS_BIBLIOTECA.md`, especialmente “Próximas etapas
   de implementação” e “Gates institucionais ainda pendentes”.
2. Avançar na validação local dos subledgers Financeiro, Biblioteca e Livraria
   com fixtures sintéticas, cobrindo atomicidade, idempotência, permissões e
   conciliação. Não preencher valores institucionais como se fossem oficiais.
3. Manter como gates as decisões do Financeiro sobre contas e centros de custo,
   a revisão LGPD de Patrimônio e qualquer implantação remota. A revisão de
   Patrimônio depende de revisor LGPD identificado; a implantação remota exige
   o MCP isolado `supabase-geef` autenticado e autorização operacional.
4. Após cada etapa validada, atualizar documentação de QA e criar um commit
   lógico antes de avançar.

## Preparação ao retomar

No checkout `C:\Projetos\site-geef`, seguir o `AGENTS.md`: iniciar e verificar
Autoreflex, buscar as skills relevantes, conferir Git e banco local e ler este
handoff. Não executar reset/import antes de validar o backup local disponível.
