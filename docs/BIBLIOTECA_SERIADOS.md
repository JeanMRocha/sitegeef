# Periódicos e fascículos da Biblioteca

O Serial Control acompanha assinaturas e fascículos previstos/recebidos na
única unidade Biblioteca GEEF. A assinatura referencia um registro bibliográfico
compartilhado. A periodicidade é mantida em um cadastro próprio e pode usar dias,
semanas, meses ou anos, além do intervalo multiplicador da assinatura. Os sete
valores comuns (semanal a anual) vêm ativos; a Biblioteca pode adicionar outros
calendários, por exemplo a cada dez dias.

Criar assinatura gera previsões até 12 meses à frente (limitadas ao fim da
assinatura). A ação de gerar previsões pode ser repetida sem duplicar datas.
Cada fascículo recebido registra operador e horário e cria, na mesma transação,
um exemplar com código único ligado à obra da Biblioteca. Se ainda não houver
obra local, ela é criada a partir do catálogo compartilhado. A Livraria não
recebe permissão de leitura/escrita nas tabelas do módulo nem nos RPCs.

## Operação

1. Cadastre o título do periódico como obra do catálogo da Biblioteca.
2. Em **Periódicos e fascículos → Periodicidades**, mantenha os calendários
   usados pela unidade. Em **Periódicos e fascículos**, informe início, periodicidade e,
   opcionalmente, escolha um fornecedor cadastrado e o fim da assinatura.
3. Ao chegar um fascículo, informe o código único do exemplar, volume, número e
   localização. O recebimento e a inclusão no acervo são atômicos.
4. Use “Gerar previsões” para preencher o horizonte futuro. A operação é
   idempotente; não altera fascículos recebidos.
5. Edite fornecedor, periodicidade ou fim de contrato com motivo. Previsões já
   criadas são preservadas; novos cálculos seguem os dados atualizados.
6. Encerre uma assinatura com motivo quando o contrato terminar. Uma assinatura
   encerrada não gera novas previsões.
7. Cancele somente fascículos ainda previstos e informe o motivo. Recebimentos
   não podem ser cancelados por essa operação.

Fornecedores usam `biblioteca_fornecedores`, compartilhado com os metadados de
aquisição de exemplares. O texto legado continua sincronizado para relatórios e
exportações existentes. Apenas a Biblioteca mantém o cadastro.

Periodicidades têm código imutável, nome, unidade e quantidade. Nomes podem ser
alterados; unidade e quantidade ficam protegidas enquanto alguma assinatura
referencia a periodicidade. Periodicidades em uso não podem ser desativadas.
Datas mensais e anuais mantêm o ajuste para o último dia do mês, incluindo anos
bissextos.

## Limites desta etapa

Não há mensalidade/cobrança vinculada ao Financeiro, conforme decisão pendente.
O relatório por fornecedor mostra assinaturas, fascículos esperados, recebidos,
pendentes e atrasados, taxa de recebimento e atraso médio/mediano em dias. A
pontualidade pode ser filtrada por período; as listas operacionais continuam
mostrando previsões e recebimentos do histórico completo. A tabela de
pontualidade pode ser exportada para CSV com o mesmo período; fórmulas de
planilha são neutralizadas antes do download.
Encerramentos, edições e cancelamentos registram motivo, operador e horário;
o acompanhamento informa previsões, atrasos, recebimentos e cancelamentos.
O histórico de fascículos usa páginas de 50 registros, ordenadas da previsão
mais recente para a mais antiga; a contagem total permite alcançar fascículos
antigos sem um corte silencioso de resultados. Os filtros de situação (previstos,
atrasados, recebidos ou cancelados) e assinatura são executados no PostgreSQL,
antes da paginação, e permanecem ao navegar pelo histórico. O filtro de atraso
usa a mesma fronteira de data do relatório: previsão anterior ao dia corrente.
O conjunto **Assinaturas e fascículos** em Relatórios da Biblioteca consolida
previsões e recebimentos por fornecedor, com totais pendentes/atrasados, taxa
de recebimento e atraso médio/mediano. O período usa a data prevista. A visão
fica disponível na tela, CSV, PDF, impressão e definições salvas; não inclui
custos nem dados pessoais.

Relatórios ficam disponíveis para consulta. Criar/editar assinaturas, gerar
previsões, receber/cancelar fascículos e manter periodicidades exigem
`pode_biblioteca_operar`; as ações repetem a validação no servidor. Não há
execução remota desta migration.
