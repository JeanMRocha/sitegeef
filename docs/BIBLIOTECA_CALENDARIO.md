# Calendário de fechamentos da Biblioteca

## Regra

Em **Regras de empréstimo**, a equipe da Biblioteca registra datas em que não
receberá devoluções e informa o motivo. Datas passadas não podem ser
cadastradas pela tela. A lista mostra até 100 fechamentos a partir de hoje.

O prazo padrão soma os dias corridos configurados e, se cair numa data
registrada, avança até encontrar uma data sem fechamento. A mesma validação
ocorre no banco ao criar ou renovar um empréstimo, inclusive quando o operador
digita manualmente um vencimento. Fins de semana não são considerados fechados
automaticamente; a instituição registra as datas que realmente não terá
expediente.

## Acesso e persistência

`biblioteca_datas_fechadas` pertence à Biblioteca GEEF. A política RLS limita
leitura e gravação a usuários com acesso ao módulo Biblioteca. A Livraria não
consegue ler, inserir ou calcular vencimentos usando o calendário da Biblioteca.
Exclusão de uma data afeta somente cálculos e gravações futuros; empréstimos já
registrados mantêm o prazo que foi gravado.

## QA local

Depois de `npm run db:local:prepare`, `npm run db:local:reset` e
`npm run db:local:import`, execute:

```powershell
npm run db:local:test-calendar
npm run qa:local:library-module
```

O teste SQL valida o cálculo sugerido, o ajuste do vencimento no trigger de
empréstimos e o isolamento RLS. O smoke autenticado verifica também que a tela
de novo empréstimo recebe um prazo sugerido válido.

A migration `20261223290000_biblioteca_calendario_fechamentos.sql` está
`prepared_local`. Nenhuma migration deste recurso foi aplicada ao Supabase
remoto.
