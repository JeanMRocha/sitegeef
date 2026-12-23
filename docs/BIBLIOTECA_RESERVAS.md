# Reservas da Biblioteca

## Política por tipo de associação

Em **Biblioteca → Associados → Tipos de associação**, cada tipo pode permitir
ou bloquear novas reservas e definir um limite de reservas ativas por pessoa.
Reserva ativa significa estado **aguardando** ou **confirmado**. O limite zero
remove o teto. Pessoas sem associação vigente ou sem tipo continuam com o
comportamento padrão da Biblioteca: reservas permitidas sem limite.

A política só se aplica a uma associação com estado ativo e vigência que inclui
a data atual. O bloqueio impede criar novas reservas; ele não cancela nem apaga
reservas existentes. Uma reserva da mesma pessoa para a mesma obra também
continua sendo recusada pela regra de duplicidade.

Os fluxos do bibliotecário e do leitor usam a mesma verificação no banco. O
limite é contado e protegido sob bloqueio da linha da pessoa, por isso chamadas
concorrentes em obras diferentes não conseguem passar juntas do teto. Tanto
reservas aguardando quanto confirmadas contam. Cancelar uma reserva aguardando
libera a vaga.

## Auditoria e acesso

Cada edição da política registra valores anteriores e novos, operador e horário.
Leitores não podem alterar políticas. A Livraria não pode listar, configurar ou
consultar a auditoria das regras de reserva. A política é configurável somente
por equipe com acesso à Biblioteca.

A equipe com permissão de consulta pode ver a fila e os detalhes das reservas.
Criar, confirmar e cancelar reserva exige `pode_biblioteca_operar`; os controles
de escrita não aparecem no perfil de consulta e as ações validam RBAC novamente
no servidor.

Quando uma cópia fica disponível, a equipe confirma a primeira reserva da fila.
Ela aparece como **Aguardando retirada**. No detalhe, **Registrar retirada e
criar empréstimo** abre o fluxo com pessoa e exemplar vinculados à reserva. O
RPC verifica novamente titular, estado confirmado e cópia reservada; outra
pessoa não consegue retirar esse exemplar. A criação do empréstimo, o estado
`retirado` da reserva e a mudança do exemplar para `emprestado` ocorrem na
mesma transação.

## QA local

A migration `20261223310000_biblioteca_politica_reservas_por_tipo.sql` está
`prepared_local`; nenhuma escrita remota foi feita. Após preparar, recriar e
importar o banco Docker:

```powershell
npm run db:local:test-reservation-policy
npm run db:local:test-reservation-concurrency
```

O teste exercita criação por bibliotecário e leitor, limite em reservas
confirmadas e aguardando, bloqueio por tipo, auditoria e isolamento RLS da
Livraria. `npm run db:local:test-reservation-checkout` confirma titularidade,
retirada e atualização atômica do exemplar. O segundo teste usa sessões
PostgreSQL paralelas para verificar que duas obras diferentes não ultrapassam
o teto da mesma pessoa.
