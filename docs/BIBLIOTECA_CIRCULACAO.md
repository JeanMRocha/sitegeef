# Circulação da Biblioteca GEEF

## Regras configuráveis

Em **Administração → Biblioteca → Regras de empréstimo**, a equipe pode
configurar prazo padrão, quantidade de renovações, exigência de associação ativa,
multas por atraso e limite de empréstimos simultâneos por pessoa. A configuração
é própria da única Biblioteca GEEF.

O limite simultâneo aceita de 0 a 100. **0 significa sem limite** e preserva o
comportamento anterior. Quando há um teto, contam somente empréstimos com estado
`em_aberto`; empréstimos devolvidos deixam de ocupar uma vaga. Reservas não
contam como empréstimos.

O banco aplica o limite em toda inserção de empréstimo. A verificação bloqueia a
linha da pessoa durante a contagem, evitando que dois operadores ocupem ao mesmo
tempo a última vaga. O RPC de circulação continua validando pessoa ativa,
exemplar disponível e associação vigente quando essa exigência está ligada.

## Renovação, devolução e auditoria

Renovações respeitam o máximo configurado e exigem prazo posterior ao atual.
Devoluções atualizam exemplar e empréstimo na mesma transação; multas são
calculadas pela regra da Biblioteca e conciliadas no módulo Financeiro. O
Financeiro aceita pagamentos parciais, mantém o saldo pendente, registra cada
parcela de forma idempotente e gera um movimento conciliado por recebimento.
Operações de circulação são gravadas em `biblioteca_emprestimo_eventos` e as
parcelas preservam valor, meio, operador e data. Na área do leitor, a pessoa vê
o total original, o que já pagou e o saldo pendente.

## QA local

`tests/sql/biblioteca-livraria-rls.sql` confirma o bloqueio de uma pessoa que
atinge o teto, a liberação de vaga depois da devolução e o funcionamento das
demais regras de associação, renovação e multa. O teste usa o banco Docker local
e reverte os dados ao terminar.
