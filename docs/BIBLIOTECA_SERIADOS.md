# Periódicos e fascículos da Biblioteca

O Serial Control acompanha assinaturas e fascículos previstos/recebidos na
única unidade Biblioteca GEEF. A assinatura referencia um registro bibliográfico
compartilhado. A previsão aceita periodicidade semanal, quinzenal, mensal,
bimestral, trimestral, semestral ou anual, com intervalo configurável.

Criar assinatura gera previsões até 12 meses à frente (limitadas ao fim da
assinatura). A ação de gerar previsões pode ser repetida sem duplicar datas.
Cada fascículo recebido registra operador e horário e cria, na mesma transação,
um exemplar com código único ligado à obra da Biblioteca. Se ainda não houver
obra local, ela é criada a partir do catálogo compartilhado. A Livraria não
recebe permissão de leitura/escrita nas tabelas do módulo nem nos RPCs.

## Operação

1. Cadastre o título do periódico como obra do catálogo da Biblioteca.
2. Em Biblioteca → Periódicos e fascículos, informe início, periodicidade e,
   opcionalmente, fornecedor e fim da assinatura.
3. Ao chegar um fascículo, informe o código único do exemplar, volume, número e
   localização. O recebimento e a inclusão no acervo são atômicos.
4. Use “Gerar previsões” para preencher o horizonte futuro. A operação é
   idempotente; não altera fascículos recebidos.

## Limites desta etapa

Não há mensalidade/cobrança vinculada ao Financeiro, conforme decisão pendente.
Também não há cancelamento de fascículo, edição da assinatura nem alertas de
atraso nesta etapa. As tabelas e mutações só são acessíveis à permissão
`pode_biblioteca`; não há execução remota desta migration.
