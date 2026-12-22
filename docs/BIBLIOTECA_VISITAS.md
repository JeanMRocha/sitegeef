# Contador de visitas da Biblioteca

O contador registra uma quantidade diária de **associados** ou **visitantes**.
Uma movimentação positiva soma visitas; um ajuste negativo corrige contagem
anterior e exige justificativa. O sistema bloqueia correções que deixariam o
total do dia abaixo de zero.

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

O teste `npm run db:local:test-visitas` cobre o registro, correção, validação
de saldo e data, isolamento da tabela e bloqueio a leitores sem permissão. Ele
executa em uma transação revertida no Supabase Docker local.

Perfis com consulta podem abrir o resumo agregado, mas não recebem o formulário
de registro/correção. A ação do servidor continua exigindo permissão efetiva de
operação da Biblioteca.
