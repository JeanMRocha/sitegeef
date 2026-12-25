# Circulação da Biblioteca GEEF

## Regras configuráveis

Em **Administração → Biblioteca → Regras de empréstimo**, a equipe pode
configurar prazo padrão, quantidade de renovações, exigência de associação ativa,
multas por atraso e limite de empréstimos simultâneos por pessoa. A configuração
é própria da única Biblioteca GEEF.

A equipe também pode definir de 0 a 365 dias de tolerância antes de cobrar a
multa. Os dias de tolerância são descontados do atraso para calcular os dias e o
valor cobrados; o estado do empréstimo continua indicando atraso desde o dia
seguinte ao vencimento. O padrão é 0, sem tolerância.

O limite simultâneo aceita de 0 a 100. **0 significa sem limite** e preserva o
comportamento anterior. Quando há um teto, contam somente empréstimos com estado
`em_aberto`; empréstimos devolvidos deixam de ocupar uma vaga. Reservas não
contam como empréstimos.

## Reserva e distribuição de exemplares

A fila de espera permanece FIFO por obra. Ao confirmar a primeira reserva, o
banco atribui o próximo exemplar disponível em ordem circular de código: depois
da última cópia usada, segue para a próxima elegível e volta ao início quando
chega ao fim. A confirmação bloqueia a obra durante a escolha e grava o último
exemplar atribuído, para evitar que duas confirmações simultâneas recebam a
mesma cópia ou pulem a ordem. A equipe confirma a reserva; a tela não oferece
uma escolha manual que possa furar o rodízio.

O teste `tests/sql/biblioteca-reserva-rodizio.sql` verifica avanço, wrap-around,
FIFO e rejeição de um exemplar fora de ordem. O teste
`scripts/test-biblioteca-reserva-rodizio-concurrency.mjs` confirma duas
confirmações paralelas em sessões distintas no banco Docker local. Execute-os
com `npm run db:local:test-reservation-round-robin` e
`npm run db:local:test-reservation-round-robin-concurrency`.

O banco aplica o limite em toda inserção de empréstimo. A verificação bloqueia a
linha da pessoa durante a contagem, evitando que dois operadores ocupem ao mesmo
tempo a última vaga. O RPC de circulação continua validando pessoa ativa,
exemplar disponível e associação vigente quando essa exigência está ligada.

Uma associação vigente também pode receber um bloqueio de circulação separado,
sem mudar o estado ou a vigência da associação. Enquanto bloqueada, a pessoa não
pode fazer empréstimo, renovar, reservar nem confirmar uma reserva. Devoluções e
cancelamentos de reservas existentes continuam disponíveis. Cada bloqueio e
liberação é gravado no histórico auditável da associação.

## Renovação, devolução e auditoria

Renovações respeitam o máximo configurado e exigem prazo posterior ao atual.
Devoluções atualizam exemplar e empréstimo na mesma transação; multas são
calculadas pela regra da Biblioteca e conciliadas no módulo Financeiro. O
Financeiro aceita pagamentos parciais, mantém o saldo pendente, registra cada
parcela de forma idempotente e gera um movimento conciliado por recebimento.
Operações de circulação são gravadas em `biblioteca_emprestimo_eventos` e as
parcelas preservam valor, meio, operador e data. Na área do leitor, a pessoa vê
o total original, o que já pagou e o saldo pendente.

## Reconciliação do histórico

No detalhe do empréstimo, operadores podem abrir uma reconciliação com categoria,
resumo e evidências verificadas e encerrá-la com a resolução. A tabela do caso
não permite escrita direta pelo aplicativo; RPCs validam `pode_biblioteca_operar`
e uma segunda tabela preserva eventos de abertura e resolução com ator e horário.
Casos e resoluções são visíveis a perfis de consulta da Biblioteca. O fluxo não
edita nem apaga o empréstimo e não recalcula multas ou pagamentos. Divergências
com efeito no razão devem ser encaminhadas ao Financeiro, e a resolução deve
descrever a conferência realizada, sem incluir dados pessoais sensíveis.

`npm run db:local:test-loan-reconciliation` verifica o isolamento por perfil,
as duas transições auditadas, a recusa de encerramento duplicado e a invariância
dos campos originais do empréstimo.

As listagens de empréstimos podem ser consultadas sem permissão de operação.
Criar empréstimo, registrar devolução e renovar exigem `pode_biblioteca_operar`;
os atalhos e formulários são ocultados a perfis somente de consulta, e as ações
repetem a validação no servidor. Empréstimos encerrados não exibem controles de
devolução ou renovação.

Para processar devoluções em sequência pelo leitor de código, abra
`/admin/biblioteca/devolucao-rapida` ou **Devolução rápida** na área de
Empréstimos. O código precisa identificar exatamente um exemplar com um único
empréstimo em aberto. A tela chama o mesmo RPC transacional da devolução
individual, que libera o exemplar ou despacha a primeira reserva da fila. Códigos
duplicados, exemplares sem empréstimo aberto e submissões repetidas são
recusados sem alterar o estado.

Após a devolução rápida, a equipe recebe um comprovante imprimível. Também é
possível abrir o comprovante nos detalhes do empréstimo. A consulta exige
permissão de consulta ou de operação da Biblioteca e mostra somente os dados
necessários ao recibo, sem e-mail da pessoa. O botão de impressão oculta os
controles da página e imprime apenas o comprovante.

## QA local

`tests/sql/biblioteca-regras-circulacao.sql` confirma regras por associação,
material e coleção, bloqueio de circulação, empréstimo, renovação, reserva,
auditoria, carência de multa e isolamento da Livraria. `npm run db:local:test-circulation-policy`
executa o arquivo em transação no banco Docker local e reverte os dados ao
terminar. `tests/sql/biblioteca-livraria-rls.sql` cobre os limites simultâneos,
integrações e demais fronteiras de acesso.
