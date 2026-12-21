# Matriz de paridade SLiMS 9 Bulian — Biblioteca GEEF

Esta matriz acompanha a adaptação funcional do SLiMS ao GEEF. Ela separa
funcionalidades existentes, paridade parcial e módulos ainda sem implementação;
uma rota ou migration isolada não conta como paridade de um módulo inteiro.

## Referências de escopo

- [Repositório oficial SLiMS 9 Bulian](https://github.com/slims/slims9_bulian) —
  descreve gestão de recursos, circulação, membership e stock taking e organiza
  as áreas administrativas de Bibliography, Circulation, Membership, Stock
  Take, Serial Control, Reporting, Master File e System.
- [Stocktake atual](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/current/) —
  registro de exemplares por código e colaboração entre operadores.
- [Histórico de inventários](https://slims.web.id/docs/user-guide/Modules/Stocktake/stocktakehistory/) —
  contagens de existentes, ausentes e emprestados.
- [Relatório do inventário](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/report/),
  [itens não processados](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/lostitems/)
  e [encerramento](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/finish/).

## Estado no GEEF

| Área SLiMS | Estado GEEF | Implementação e lacunas verificáveis |
|---|---|---|
| Bibliography / OPAC | Parcial | `catalogo_livros`, obras e exemplares compartilhados entre Biblioteca e Livraria; busca pública, reserva pelo leitor e empréstimos próprios. Cadastro normalizado e etiquetas Code 39 imprimíveis existem. Ainda faltam acervo digital e processamento completo de etiquetas/identificadores alternativos. |
| Circulation | Parcial | Empréstimo, devolução, renovação com regra, fila de reservas, histórico/auditoria e multas integradas ao razão. Não há reserva de sala ou empréstimo interbibliotecas. |
| Membership | Parcial | Associação própria da Biblioteca ligada a pessoas GEEF, histórico de estado e elegibilidade configurável. Tipos de associação e fluxo próprio de renovação ainda precisam ser concluídos; mensalidade não é presumida. |
| Stock Take | Pendente | Sem sessão de inventário, varredura de códigos, progresso, itens não localizados, histórico ou relatório de encerramento. |
| Serial Control | Pendente | Sem assinatura de periódicos, previsão/recepção de fascículos ou histórico de exemplares seriados. |
| Reporting | Parcial | Contadores de acervo, circulação, reservas, associações e multas; lista operacional, filtro temporal da circulação e CSV completo. Faltam filtros por local/categoria, relatórios configuráveis e exportação pronta para impressão/PDF. |
| Master File | Parcial | Autores múltiplos, editoras, assuntos, localizações, tipos de material e coleções têm entidades normalizadas, manutenção administrativa, conciliação de legado e formulários ligados. Ainda faltam etiquetas/códigos de barras de impressão e mais tipos de autoridade bibliográfica. |
| System | Parcial | Regras de empréstimo, integração financeira e RBAC. Backup operacional, indexação/reindexação do catálogo e configurações próprias da Biblioteca ainda não compõem uma área de sistema do módulo. |

## Ordem de implementação

1. Stock Take: iniciar sessão com filtros institucionais, capturar exemplares
   por código, permitir operadores concorrentes, mostrar progresso e itens não
   localizados e encerrar preservando o histórico. Ausentes serão marcados para
   revisão; não serão apagados automaticamente.
2. Master File: normalizar autores, editoras, assuntos/tipos e localização,
   mantendo a identidade compartilhada com a Livraria e conciliando valores
   livres existentes.
3. Membership: implementar tipos, vigência, renovação e estado de associação
   conforme as decisões institucionais ainda pendentes.
4. Reporting: filtros de período e dimensões do acervo, totais consistentes,
   CSV e visão imprimível.
5. Serial Control: modelar assinatura, fascículos previstos/recebidos e
   exemplares seriados, alinhados aos periódicos realmente mantidos pelo GEEF.
6. System: consolidar preferências da Biblioteca, manutenção/reindexação e
   orientação de backup compatível com o Supabase gerenciado.

Cada etapa exige migration local, teste de segurança por perfil, fluxo browser
com fixture, documentação e commit próprio. Nenhuma migration é aplicada ao
projeto remoto neste fluxo.
