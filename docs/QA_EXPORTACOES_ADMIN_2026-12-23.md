# Auditoria de saídas administrativas — Biblioteca

**Data:** 23/12/2026  
**Tipo:** revisão estática e testes locais; nenhuma linha real foi consultada ou exportada.

## Saídas verificadas

| Rota | Permissão aplicada | Campos verificados | Limites e cabeçalhos |
|---|---|---|---|
| `/api/admin/biblioteca/associados/exportar` | `pode_biblioteca_operar` | Nome, carteirinha, tipo e estado da associação, bloqueio de circulação e vigência. Não inclui e-mail, documento ou observações. | Busca até 120 caracteres, até 100 mil linhas, CSV escapado, `private, no-store`, `nosniff`. |
| `/api/admin/biblioteca/circulacao` | `pode_biblioteca_consultar` | Nome do leitor, obra, exemplar e datas do empréstimo. Não inclui e-mail. | Busca limitada a 120 caracteres no serviço, até 100 mil linhas, CSV limitado, `private, no-store`, `nosniff`. |
| `/api/admin/biblioteca/relatorios` | `pode_biblioteca_consultar` | Indicadores, agregações, nomes nos conjuntos de empréstimos, circulação por associação e valores financeiros da circulação. | Filtros validados, CSV limitado, `private, no-store`, `nosniff`. |
| `/api/admin/biblioteca/relatorios/pdf` | `pode_biblioteca_consultar` | Mesmos conjuntos selecionáveis do CSV; empréstimos podem incluir nome do leitor. | PDF limitado, `private, no-store`, `nosniff`. |

## Decisão pendente antes de alterar o padrão

`parseBibliotecaReportDatasets` seleciona todos os sete conjuntos quando o
parâmetro `datasets` não está presente ou está vazio. Isso inclui `abertos`,
`atrasados`, `associacao` e `financeiro`; portanto, uma chamada ao CSV/PDF sem
filtro exporta dados pessoais de empréstimos, estado de associação e valores
financeiros para qualquer sessão que tenha `pode_biblioteca_consultar`.

O relatório também pode mostrar contagens de grupos de associação pequenos. A
consulta está agregada, mas não há threshold de supressão de células pequenas.
Definir datasets padrão, permissão financeira separada ou threshold muda a
exposição e requer decisão institucional. Nenhuma dessas regras foi alterada
nesta auditoria.

A skill local `lgpd-governanca` exige revisor LGPD identificado antes de alterar
saídas com dados de associação, histórico de empréstimos ou valores. A pesquisa
no checkout não encontrou responsável revisor nomeado; a pergunta de
encaminhamento foi enviada ao usuário e segue pendente.

## Evidência local

- `npx vitest run tests/biblioteca-report-datasets.test.ts tests/biblioteca-report-export.test.ts tests/biblioteca-report-pdf-route.test.ts tests/biblioteca-association-export-route.test.ts` — 4 arquivos e 29 testes aprovados.
- Os testes confirmam autenticação/permissão, seleção dos datasets, limites,
  proteção contra fórmulas CSV, minimização do CSV de associados e cabeçalhos
  de cache/conteúdo.
- Não houve chamada ao Supabase remoto nem exportação de registros reais.
