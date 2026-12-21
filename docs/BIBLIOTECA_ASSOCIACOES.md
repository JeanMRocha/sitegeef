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
- **Nova vigência** encerra a associação ativa no dia anterior ao novo início e
  cria outra linha de histórico atomicamente. A equipe informa as datas e pode
  escolher um tipo ativo; nenhum prazo padrão é calculado. O novo início não
  pode estar no futuro nem se sobrepor à vigência anterior.
- A tela distingue **Vigente**, **A iniciar**, **Vencida**, **Suspensa** e
  **Encerrada** usando o estado registrado e as datas de início/fim. A data final
  é inclusiva, como na verificação de elegibilidade da circulação. O relatório
  conta como ativas somente associações dentro da vigência hoje.
- A ação **Histórico** registra criação, renovação, mudança de estado, tipo,
  vigência e demais campos alterados, com operador e horário. A trilha não copia
  observações nem outros valores pessoais. Associações anteriores à migration
  recebem um evento de referência que identifica o estado inicial conhecido,
  sem alegar que os eventos antigos foram reconstruídos. Registros não podem ser
  excluídos; encerre a vigência para preservar a história.
- Permanecem pendentes as decisões institucionais sobre prazos automáticos,
  critérios de elegibilidade e eventual cobrança.

## Segurança e dados

As tabelas negam acesso direto a `anon` e `authenticated`; Server Actions
verificam `pode_biblioteca` ou papel `bibliotecario` e executam RPCs com
`SECURITY DEFINER`, `search_path` restrito e checagem interna de acesso. O
histórico tem a mesma checagem e o perfil Livraria não pode consultá-lo. O
cadastro de tipo é opcional, então associações antigas continuam válidas e
aparecem como **Sem classificação**.

As migrations de tipos, renovação e auditoria foram declaradas como
`prepared_local`. Validar com `npm run db:local:prepare`, `npm run
db:local:reset` e `npm run db:local:test-rls`. Não aplicar ao Supabase remoto
sem passar pelo gate de migration e autorização operacional correspondente.
