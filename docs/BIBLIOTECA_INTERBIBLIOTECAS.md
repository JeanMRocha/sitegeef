# Intercâmbio entre bibliotecas

O fluxo interbibliotecas mantém pedidos de obras emprestadas por instituições
parceiras separados da reserva de exemplar feita por um leitor do GEEF. A
solicitação guarda direção (entrada ou saída), referência bibliográfica,
instituição parceira e, quando aplicável, pessoa, obra e exemplar do acervo.

## Estados e auditoria

O banco aceita as transições `solicitada → em análise → aprovada → em trânsito
→ recebida → devolvida`. Uma solicitação pode ser recusada antes da aprovação
ou cancelada antes de entrar em trânsito. Transições fora dessa sequência são
rejeitadas. Cada criação e mudança grava operador, horário, estado anterior,
estado novo e motivo opcional na tabela de eventos.

## Segurança

Consulta exige `pode_biblioteca_consultar`; gravação exige
`pode_biblioteca_operar` dentro das funções PostgreSQL. As tabelas não permitem
escrita direta por sessões autenticadas e não concedem acesso a `anon`. Este
Pedidos enviados a outra biblioteca não alteram os exemplares GEEF. Para um
pedido recebido, a aprovação marca o exemplar vinculado como
`interbiblioteca`, bloqueando empréstimos e reservas locais. O banco rejeita a
aprovação se houver empréstimo ou reserva local ativo. Cancelar antes do envio
ou registrar a devolução libera o exemplar novamente. A atualização é
transacional e concorre com a criação de empréstimos sob o bloqueio da linha do
exemplar.

## QA local

`npm run db:local:test-interbibliotecas` verifica a sequência permitida,
negação de transição terminal, trilha de auditoria, bloqueio do empréstimo
local, liberação por devolução e cancelamento, além da negação ao perfil
Financeiro no Supabase Docker local. Nenhuma migration remota é aplicada.
O smoke `npm run qa:local:library-module` abre a rota autenticada como operador;
`npm run qa:local:library-consult-only` confirma que o perfil de consulta não
recebe controles de escrita. O fluxo de gravação no navegador ainda não tem
teste autenticado conclusivo; o smoke de rota confirma renderização e navegação,
enquanto o SQL cobre a sequência transacional de escrita.
