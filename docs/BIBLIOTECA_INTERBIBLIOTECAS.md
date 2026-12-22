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
fluxo não altera exemplares ou empréstimos locais: o vínculo com o exemplar é
referencial. A tela administrativa permite criar instituição e pedido,
acompanhar a sequência de estados e consultar a trilha. A integração do
transporte e da custódia física ainda exige regras próprias e aceite de ponta a
ponta.

## QA local

`npm run db:local:test-interbibliotecas` verifica a sequência permitida,
negação de transição terminal, trilha de auditoria e negação ao perfil
Financeiro no Supabase Docker local. Nenhuma migration remota é aplicada.
O smoke `npm run qa:local:library-module` abre a rota autenticada como operador;
`npm run qa:local:library-consult-only` confirma que o perfil de consulta não
recebe controles de escrita. O fluxo de gravação no navegador ainda não tem
teste autenticado conclusivo; o smoke de rota confirma renderização e navegação,
enquanto o SQL cobre a sequência transacional de escrita.
