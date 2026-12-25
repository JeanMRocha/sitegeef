# Contador de visitas da Biblioteca

O contador registra uma quantidade diária de **associados** ou **visitantes**.
Uma movimentação positiva soma visitas; um ajuste negativo corrige contagem
anterior e exige justificativa. O sistema bloqueia correções que deixariam o
total do dia abaixo de zero.

Cada envio usa uma chave UUID. Se o mesmo formulário for repetido, o banco
retorna o evento já gravado sem somar a quantidade outra vez. A mesma chave não
pode ser reutilizada com outro valor ou por outra pessoa operadora.
Cada operador pode registrar até 60 eventos em uma janela móvel de uma hora;
reenvios idempotentes do mesmo evento continuam válidos e não consomem outro
lançamento. O limite é aplicado e serializado no banco, inclusive entre
instâncias da aplicação.

O fluxo preserva a privacidade: não registra nome, e-mail, documento, IP ou
conta dos visitantes. Cada movimentação guarda o operador autenticado e o
horário de registro. Só a equipe com permissão de operação pode registrar ou
corrigir valores; a consulta exige permissão de leitura da Biblioteca. O banco
não permite leitura direta da tabela pelo navegador: as duas operações passam
por funções com verificação de RBAC.

Na área **Administração → Biblioteca → Visitas**, o período pode abranger até
366 dias e terminar em qualquer data até hoje. A tela mostra totais por
associados e visitantes e uma linha por dia, inclusive em dias sem movimento.
Datas de registro podem voltar até 365 dias.

O teste `npm run db:local:test-visitas` cobre o registro, repetição idempotente,
limite de lançamentos, rejeição de chave reutilizada com outro conteúdo,
correção, validação de saldo e data, isolamento da tabela e bloqueio a leitores
sem permissão. O teste de concorrência `npm run db:local:test-concurrency`
disputa a mesma chave em duas sessões PostgreSQL e confirma que existe um único
evento. Ambos usam o Supabase Docker local.

Perfis com consulta podem abrir o resumo agregado, mas não recebem o formulário
de registro/correção. A ação do servidor continua exigindo permissão efetiva de
operação da Biblioteca.

As migrations `20261224390000_biblioteca_visitas_idempotencia.sql` e
`20261224400000_biblioteca_limitar_contador_visitas.sql` adicionam a chave
idempotente e o limite de lançamentos e são preparadas no banco Docker local.
Elas não foram aplicadas ao Supabase remoto.
