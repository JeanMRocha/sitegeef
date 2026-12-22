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

Quando uma obra solicitada pelo GEEF chega da parceira, a transição cria um
exemplar temporário rastreável na circulação normal, vinculado à solicitação e
com origem institucional identificada. O código começa com `IB-`; se a obra já
existe no catálogo, a cópia usa o registro bibliográfico correspondente. Caso
contrário, o fluxo cria a obra com título, autoria e ISBN informados no pedido.
O leitor pode receber a cópia pelos fluxos normais de empréstimo e reserva. A
Biblioteca não pode emprestá-la a uma segunda instituição. A cópia é excluída
dos inventários patrimoniais GEEF enquanto estiver sob empréstimo da parceira.

Ao devolvê-la à instituição parceira, o banco exige que não haja empréstimo
local em aberto nem reserva pendente, registra operador/data e muda o exemplar
para `interbiblioteca_devolvida`, que o retira da circulação e do inventário.
O vínculo preserva a trilha mesmo depois da devolução.

## QA local

`npm run db:local:test-interbibliotecas` verifica a sequência permitida,
negação de transição terminal, trilha de auditoria, bloqueio do empréstimo
local concedido pelo GEEF, criação e empréstimo local da cópia recebida,
impedimento de devolução à parceira durante empréstimo aberto, retirada de
circulação e cancelamento, além da negação ao perfil Financeiro no Supabase
Docker local. Nenhuma migration remota é aplicada.
O smoke `npm run qa:local:library-module` abre a rota autenticada como operador;
`npm run qa:local:library-consult-only` confirma que o perfil de consulta não
recebe controles de escrita. O fluxo de gravação no navegador ainda não tem
teste autenticado conclusivo; o smoke de rota confirma renderização e navegação,
enquanto o SQL cobre a sequência transacional de escrita.
