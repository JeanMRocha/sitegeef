# QA local — disponibilidade no OPAC — 2026-12-22

## Entrega

O catálogo público pode restringir resultados a obras ativas com pelo menos
um exemplar cuja situação esteja ativa e liberada para empréstimo. O banco
filtra antes da contagem e da paginação. O perfil anônimo não lê diretamente a
tabela `public.exemplares`; a lista continua usando a RPC pública de escopo
limitado, que retorna apenas IDs de obras e o total.

## Validação local

- `npm run db:local:prepare` preparou as 136 migrations do checkout; depois
  `npx supabase migration up --local --workdir .local-geef` aplicou e registrou
  as versões locais pendentes, incluindo `20261224150000_biblioteca_opac_filtrar_disponibilidade.sql`.
- `npm run db:local:test-opac-availability`: passou; validou obra com exemplar
  liberado, exemplar emprestado, situação inativa, obra sem exemplar, contagem,
  permissão de execução da RPC e ausência de `SELECT` anônimo na tabela.
- `npm run qa:local:library-suite`: 22 comandos concluídos. Vitest passou com
  54 arquivos e 367 testes; type-check passou; smoke autenticado passou com 40
  grupos e validou a busca filtrada com três exemplares disponíveis. O perfil
  anônimo continuou redirecionado nas 46 páginas administrativas e recebeu 403
  nos 15 handlers administrativos.
- O teste do perfil consulta-only, o volume dos relatórios e os demais testes
  SQL da suíte também passaram. As fixtures de navegador são temporárias e
  removidas pelo smoke.
- Reexecução final de `npm run qa:local:library-module`: 40 grupos aprovados;
  combinação de disponibilidade e Z–A retornou as três obras certas. A limpeza
  confirmou zero obras e zero linhas de catálogo com o prefixo da fixture.
- O runtime QA foi aberto na porta 3519 usando o Supabase Docker local e
  encerrado ao final da validação. A suíte não reiniciou nem reimportou o banco.

## Limites

Não houve leitura ou escrita no Supabase remoto. A migration permanece pendente
de qualquer implantação remota e precisa passar pelos gates institucionais de
migration antes de produção.
