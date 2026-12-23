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
| Bibliografia e exemplares | Catálogo mestre compartilhado com a Livraria; obra bibliográfica separada de exemplar físico; autoridades, identificadores, MARC, CSV, ficha MODS XML individual pública, capa, etiqueta, P2P e catalogação SRU. | Implementado no módulo Biblioteca. Ver `BIBLIOTECA_DADOS_EDITORIAIS.md`, `BIBLIOTECA_CATALOGO_AUTORIDADES.md`, `BIBLIOTECA_IMPORTACAO_CSV.md`, `BIBLIOTECA_MODS_XML.md`, `BIBLIOTECA_P2P.md` e os smokes da suíte local. |
| OPAC e descoberta | Pesquisa simples/aproximada e avançada, filtros, paginação, disponibilidade, ordenação, detalhe, RSS, OAI-PMH e destaque na home. | Implementado. Ver `BIBLIOTECA_SISTEMA.md`, `BIBLIOTECA_OAI_PMH.md` e documentação `QA_BIBLIOTECA_OPAC_*`. |
| Circulação | Empréstimos, devolução e comprovante, renovação, reservas FIFO/rodízio, bloqueios, calendário explícito, regras por tipo de associação/material/coleção, multas e parcelas. | Implementado com regra única da Biblioteca GEEF, configurável. Ver `BIBLIOTECA_CIRCULACAO.md`, `BIBLIOTECA_REGRAS_CIRCULACAO.md`, `BIBLIOTECA_RESERVAS.md` e QA SQL concorrente. |
| Membership | Associação de leitor como registro próprio ligado a `pessoas`, tipos locais, vigência, suspensão, renovação, histórico, carteirinha e importação de CSV SLiMS/GEEF. | Implementado com identidade centralizada no GEEF. O módulo não duplica cadastro pessoal nem cria preferência temática ou campo livre de lembrete de SLiMS; uma necessidade concreta deve passar por classificação e revisão LGPD antes de coletar novos dados. Ver `BIBLIOTECA_ASSOCIACOES.md`. |
| Master Files | Cadastros normalizados de autores, assuntos, editoras, idiomas, locais, tipos e situações, identificadores e campos personalizados. | Implementado. Ver `BIBLIOTECA_CATALOGO_AUTORIDADES.md`, `BIBLIOTECA_CAMPOS_PERSONALIZADOS.md` e `BIBLIOTECA_MARCADORES.md`. |
| Stock Take | Snapshot imutável por sessão, escopo opcional, leitura manual ou lista TXT/CSV, códigos extras, pendências e reconciliação exportável. | Implementado. Divergência não apaga nem marca exemplar automaticamente; a equipe revisa e decide no fluxo de manutenção do catálogo. Ver `BIBLIOTECA_INVENTARIO_ACERVO.md` e `QA_BIBLIOTECA_INVENTARIO_IMPORTACAO_LISTA_2026-12-23.md`. |
| Reporting | Filtros, datasets de acervo/circulação/indicadores/atrasados/abertos/tendência/estado associativo/financeiro da circulação/inventário/seriados/aquisições, definições salvas, fórmulas, CSV, impressão e PDF paginado. | Cobertura operacional implementada. Valores de pagamento de aquisições são consolidados em relatório separado, restrito ao Financeiro; o relatório operacional da Biblioteca omite preços e pagamentos. Os conjuntos operacionais de inventário, seriados e aquisições não incluem dados pessoais. Ver `BIBLIOTECA_RELATORIOS.md` e `BIBLIOTECA_FINANCEIRO_AQUISICOES.md`. |
| Serial Control | Assinaturas, previsões de fascículos, periodicidades, atrasos, recebimento e criação transacional de exemplar. | Implementado. Ver `BIBLIOTECA_SERIADOS.md` e testes locais da suíte. |
| System | Regras locais da Biblioteca, códigos, fechamentos, lembretes, armazenamento e operação do OPAC; RBAC e proteção no servidor e banco. | Fluxos e configurações estão implementados e validados no Docker local, incluindo abas para o operador. Não há prova de implantação remota ou produção. Backup/restauração são responsabilidade da infraestrutura. Ver `BIBLIOTECA_SISTEMA.md` e `LOCAL_GEEF_DATABASE.md`. |
| Conteúdo digital | Documentos ligados ao catálogo, armazenamento privado, publicação por documento, leitura e downloads com autorização. | Implementado. Ver `BIBLIOTECA_ACERVO_DIGITAL.md` e auditoria local de integridade. |
| Aquisições | Pedidos, cotações, aprovação por alçada, recebimento e compromisso de orçamento; origem tipada para integração ao razão. | Implementado como domínio próprio integrado ao Financeiro. Contas e centros oficiais dependem de parametrização pelo Financeiro; nenhum mapeamento institucional foi presumido. Ver `BIBLIOTECA_AQUISICOES.md` e `BIBLIOTECA_FINANCEIRO_AQUISICOES.md`. |
| Segurança e RBAC | Papéis, permissões efetivas, consulta versus operação, RLS, autorização em ações e RPCs, auditoria e smoke anônimo. | Biblioteca/Livraria validadas no Docker local; ambiente remoto não verificado. Patrimônio continua com lacuna RBAC/RLS adjacente registrada em `QA_RBAC_PATRIMONIO_2026-12-23.md` e aguarda revisor LGPD identificado. |

## Estado de entrega e gates

- **Implementação e QA local:** fluxos da Biblioteca e suas integrações foram
  testados no banco Docker e no runtime local; isso não certifica o ambiente
  Supabase remoto nem produção.
- **Parâmetros financeiros institucionais:** os smokes usam contas e centros de
  custo sintéticos e restauram as configurações anteriores. O Financeiro ainda
  precisa definir os códigos oficiais de receita, despesa e centro de custo
  antes do aceite contábil de multas, aquisições e vendas.
- **Tarefeiros e eventos/ações:** a tela do razão não anuncia esses filtros como
  integrações disponíveis. O checkout ainda não possui subledgers nem produtores
  financeiros transacionais para esses domínios; a arquitetura prevê origem
  tipada, mas não prova um fluxo implementado.
- **Segurança do Patrimônio:** RLS está desativado e há grants amplos no banco
  local; as actions não repetem autorização. A correção aguarda revisão LGPD
  identificada e está fora da afirmação de paridade segura do módulo Biblioteca.
- **Integração remota:** migrations não foram aplicadas nem verificadas no
  Supabase remoto. A implantação requer gate separado e validação do MCP
  `supabase-geef`.

## Validação local mais recente

Em 23/12/2026, `npm run qa:local:library-suite` concluiu **47/47 comandos**,
**854 testes em 86 arquivos**, type-check, smoke autenticado de 57 grupos,
consulta-only e relatórios de volume. O teste específico percorreu as cinco
abas de configuração e verificou os destinos próprios em viewport móvel. Os
smokes exercitam gravação financeira sintética, integração da Livraria ao razão,
relatório financeiro de aquisições, RBAC e restauração de configurações após a
execução. Ver `QA_BIBLIOTECA_SUITE_COMPLETA_2026-12-23.md`. Esta evidência vale
somente para o Docker e runtime local; não prova valores institucionais,
conciliação contábil aprovada, implantação remota ou produção.
