# Associações da Biblioteca

Associação da Biblioteca é um registro de módulo ligado a uma pessoa GEEF. Ela
não substitui `pessoa_vinculos` e não altera a associação institucional. O
catálogo opcional de tipos serve somente para classificar o cadastro. Tipos não
definem cobrança, duração, limite, renovação nem elegibilidade para empréstimo.

## Operação

- Em **Biblioteca → Associados**, a equipe pode buscar pessoas, consultar o
  estado e período de cada associação e manter a classificação.
- **Nova associação** permite escolher pessoa ativa, tipo opcional, início, fim
  previsto e observação.
- **Tipos de associação** permite criar e desativar classificações locais.
  Desativar preserva os registros históricos; tipo desativado não pode ser
  atribuído em novos cadastros.
- Os procedimentos de vigência e renovação ainda exigem decisões institucionais
  antes de automatizar prazo ou renovação.

## Segurança e dados

As tabelas negam acesso direto a `anon` e `authenticated`; Server Actions
verificam `pode_biblioteca` ou papel `bibliotecario` e executam RPCs com
`SECURITY DEFINER`, `search_path` restrito e checagem interna de acesso. O
cadastro de tipo é opcional, então associações antigas continuam válidas e
aparecem como **Sem classificação**.

A migration `20261221200000_biblioteca_tipos_associacao.sql` foi declarada como
`prepared_local`. Validar com `npm run db:local:prepare`, `npm run
db:local:reset` e `npm run db:local:test-rls`. Não aplicar ao Supabase remoto
sem passar pelo gate de migration e autorização operacional correspondente.
