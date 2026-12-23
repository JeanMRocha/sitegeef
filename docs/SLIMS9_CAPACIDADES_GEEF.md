# Matriz de capacidades SLiMS 9 e GEEF

**Referência da comparação:** 23/12/2026  
**Objetivo:** acompanhar paridade funcional adaptada do SLiMS 9 Bulian sem
importar decisões de dados, operação ou infraestrutura que não pertencem ao
GEEF.

O SLiMS descreve os módulos principais como Bibliography, Circulation,
Membership, Master File, Stock Take, Reporting, Serial Control e System. A
matriz usa essa divisão como checklist e considera também OPAC, conteúdo digital,
interoperabilidade e integrações mostradas na documentação oficial.

Fontes: [repositório oficial SLiMS 9 Bulian](https://github.com/slims/slims9_bulian),
[visão geral de capacidades SLiMS](https://slims.web.id/web/pages/about/).

## Cobertura funcional

| Capacidade SLiMS | Implementação adaptada no GEEF | Estado e evidência |
|---|---|---|
| Bibliografia e exemplares | Catálogo mestre compartilhado com a Livraria; obra bibliográfica separada de exemplar físico; autoridades, identificadores, MARC, CSV, capa, etiqueta, P2P e catalogação SRU. | Implementado no módulo Biblioteca. Ver `BIBLIOTECA_DADOS_EDITORIAIS.md`, `BIBLIOTECA_CATALOGO_AUTORIDADES.md`, `BIBLIOTECA_IMPORTACAO_CSV.md`, `BIBLIOTECA_P2P.md` e os smokes da suíte local. |
| OPAC e descoberta | Pesquisa simples/aproximada e avançada, filtros, paginação, disponibilidade, ordenação, detalhe, RSS, OAI-PMH e destaque na home. | Implementado. Ver `BIBLIOTECA_SISTEMA.md`, `BIBLIOTECA_OAI_PMH.md` e documentação `QA_BIBLIOTECA_OPAC_*`. |
| Circulação | Empréstimos, devolução e comprovante, renovação, reservas FIFO/rodízio, bloqueios, calendário explícito, regras por tipo de associação/material/coleção, multas e parcelas. | Implementado com regra única da Biblioteca GEEF, configurável. Ver `BIBLIOTECA_CIRCULACAO.md`, `BIBLIOTECA_REGRAS_CIRCULACAO.md`, `BIBLIOTECA_RESERVAS.md` e QA SQL concorrente. |
| Membership | Associação de leitor como registro próprio ligado a `pessoas`, tipos locais, vigência, suspensão, renovação, histórico, carteirinha e importação de CSV SLiMS/GEEF. | Implementado com identidade centralizada no GEEF. O módulo não duplica cadastro pessoal nem cria preferência temática ou campo livre de lembrete de SLiMS; uma necessidade concreta deve passar por classificação e revisão LGPD antes de coletar novos dados. Ver `BIBLIOTECA_ASSOCIACOES.md`. |
| Master Files | Cadastros normalizados de autores, assuntos, editoras, idiomas, locais, tipos e situações, identificadores e campos personalizados. | Implementado. Ver `BIBLIOTECA_CATALOGO_AUTORIDADES.md`, `BIBLIOTECA_CAMPOS_PERSONALIZADOS.md` e `BIBLIOTECA_MARCADORES.md`. |
| Stock Take | Snapshot imutável por sessão, escopo opcional, leitura manual ou lista TXT/CSV, códigos extras, pendências e reconciliação exportável. | Implementado. Divergência não apaga nem marca exemplar automaticamente; a equipe revisa e decide no fluxo de manutenção do catálogo. Ver `BIBLIOTECA_INVENTARIO_ACERVO.md` e `QA_BIBLIOTECA_INVENTARIO_IMPORTACAO_LISTA_2026-12-23.md`. |
| Reporting | Filtros, datasets de acervo/circulação/indicadores/atrasados/abertos/tendência/estado associativo/financeiro da circulação/inventário/seriados/aquisições, definições salvas, fórmulas, CSV, impressão e PDF paginado. | Cobertura operacional implementada. Valores de pagamento de aquisições são consolidados em relatório separado, restrito ao Financeiro; o relatório operacional da Biblioteca omite preços e pagamentos. Os conjuntos operacionais de inventário, seriados e aquisições não incluem dados pessoais. Ver `BIBLIOTECA_RELATORIOS.md` e `BIBLIOTECA_FINANCEIRO_AQUISICOES.md`. |
| Serial Control | Assinaturas, previsões de fascículos, periodicidades, atrasos, recebimento e criação transacional de exemplar. | Implementado. Ver `BIBLIOTECA_SERIADOS.md` e testes locais da suíte. |
| System | Regras locais da Biblioteca, códigos, fechamentos, lembretes, armazenamento e operação do OPAC; RBAC e proteção no servidor e banco. | Implementado para os limites do módulo. Backup/restauração são responsabilidade da infraestrutura, não uma ação administrativa da Biblioteca. Ver `BIBLIOTECA_SISTEMA.md` e `LOCAL_GEEF_DATABASE.md`. |
| Conteúdo digital | Documentos ligados ao catálogo, armazenamento privado, publicação por documento, leitura e downloads com autorização. | Implementado. Ver `BIBLIOTECA_ACERVO_DIGITAL.md` e auditoria local de integridade. |
| Aquisições | Pedidos, cotações, aprovação por alçada, recebimento e compromisso de orçamento; origem tipada para integração ao razão. | Implementado como domínio próprio integrado ao Financeiro. Contas e centros oficiais dependem de parametrização pelo Financeiro; nenhum mapeamento institucional foi presumido. Ver `BIBLIOTECA_AQUISICOES.md` e `BIBLIOTECA_FINANCEIRO_AQUISICOES.md`. |
| Segurança e RBAC | Papéis, permissões efetivas, consulta versus operação, RLS, autorização em ações e RPCs, auditoria e smoke anônimo. | Implementado para Biblioteca/Livraria. A auditoria de Patrimônio é uma lacuna adjacente do ERP e está registrada separadamente; sua correção aguarda revisor LGPD identificado. |

## Próximo incremento funcional

A consolidação financeira de aquisições está implementada no módulo Financeiro,
com relatório por mês/forma e CSV. Totais operacionais por situação,
quantidade solicitada e recebida continuam disponíveis no relatório da
Biblioteca, sem dados pessoais, preços ou fornecedor.

## Validação global mais recente

Em 23/12/2026, o banco Docker local recebeu reset pelas 179 migrations e
restauração do snapshot sintético. `npm run qa:local:library-suite` terminou
42/42 comandos, com 807 testes Vitest, type-check, smoke browser autenticado,
RBAC consulta-only e relatórios de volume. O registro completo está em
`QA_BIBLIOTECA_SUITE_COMPLETA_2026-12-23.md`. Essa evidência é local; não prova
implantação nem comportamento do Supabase remoto.

Após a integração dos relatórios de seriados e aquisições operacionais, a
migration 181 foi aplicada ao Docker local e a suíte passou 44/44 comandos,
com 816 testes em 80 arquivos, type-check, 55 grupos de smoke, consulta-only e
relatório de volume. A execução incluiu tela, CSV e PDF dos dois conjuntos e
não alterou banco remoto.

Na revalidação do relatório financeiro de aquisições, a suíte passou 45/45
comandos, 823 testes em 82 arquivos, type-check e 56 grupos de smoke; a
exportação financeira privada, a rejeição de período inválido e a negação a
anônimos passaram no ambiente Docker local. Não houve operação remota.
