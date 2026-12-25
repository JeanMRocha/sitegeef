# Associações da Biblioteca

Associação da Biblioteca é um registro de módulo ligado a uma pessoa GEEF. Ela
não substitui `pessoa_vinculos` e não altera a associação institucional. O
catálogo opcional de tipos classifica o cadastro e pode fornecer uma duração
padrão em dias. Tipos não definem cobrança nem a exigência de elegibilidade para
empréstimo.

## Operação

- Em **Biblioteca → Associados**, a equipe pode buscar pessoas, consultar o
  estado e período de cada associação, conferir seu código permanente e manter
  a classificação.
- Operadores da Biblioteca podem exportar a lista filtrada em CSV. O arquivo
  inclui nome, carteirinha, tipo, estado, bloqueio de circulação e vigência;
  não inclui e-mail, documento nem observações. A exportação usa lotes de até
  mil registros, limita a busca a 120 caracteres e recusa mais de 100 mil
  associações. A permissão de consulta continua permitindo a tela, mas não o
  download em massa.
- **Importar CSV** aceita os cabeçalhos `member_email,register_date,expire_date`
  do SLiMS e `email,inicio_em,fim_em` do GEEF, em UTF-8, até 2 MB e 500 linhas.
  Datas devem estar no formato ISO `AAAA-MM-DD`. A coluna SLiMS `is_pending=1`
  é mapeada para associação suspensa, preservando o bloqueio de circulação. A
  equipe pode atribuir um tipo local opcional à carga. A prévia resolve cada
  e-mail contra pessoas GEEF ativas e sem ambiguidade; não cria nem altera
  pessoas. E-mails ausentes,
  repetidos no arquivo, ambíguos, ligados a pessoas inativas e conflitos com
  associação vigente são recusados ou sinalizados. A aplicação ignora uma
  vigência idêntica já existente e cria as demais pela RPC protegida, gerando
  carteirinha e histórico de auditoria no banco. O CSV de resposta nunca
  devolve os e-mails usados na busca.
- **Carteirinha** imprime nome, tipo, estado, vigência e o código Code 39 da
  associação. O código é atribuído pelo banco, único e imutável; nova vigência
  recebe outro código por ser um novo registro. O leitor não precisa receber ou
  exibir dados de conta GEEF no cartão. A busca de associados aceita o código
  impresso, incluindo a entrada de leitores de código de barras.
- No portal privado `/leitor/associacao`, cada leitor consulta e imprime as
  carteirinhas ligadas à sua conta. A RPC deriva a pessoa da sessão autenticada,
  não aceita um identificador informado pelo navegador e retorna somente os
  dados necessários ao cartão. A pessoa não recebe permissão de leitura direta
  das tabelas de associações. O link fica disponível na área `/leitor`.
- **Novo Empréstimo** aceita o código da carteirinha para selecionar a pessoa
  ativa. O código localiza a identidade; a operação de empréstimo continua
  aplicando no RPC a exigência de associação configurada para a Biblioteca.
  Um leitor que emula teclado pode enviar o código e Enter; hardware físico
  ainda precisa de verificação na operação local.
- **Nova Reserva** também aceita o código para preencher o mesmo cadastro de
  pessoa ativa. Reservar não substitui as regras verificadas quando o
  empréstimo for registrado.
- **Nova associação** permite escolher pessoa ativa, tipo opcional, início, fim
  previsto e observação.
- **Tipos de associação** permite criar e desativar classificações locais.
  Cada tipo pode ter vigência padrão em dias (1 a 3650) ou ficar sem prazo.
  Desativar preserva os registros históricos; tipo desativado não pode ser
  atribuído em novos cadastros. A política do tipo também permite bloquear
  reservas ou limitar quantas reservas aguardando/confirmadas uma pessoa mantém;
  zero significa sem teto. Sem associação vigente, a Biblioteca permite reserva
  sem limite, preservando o comportamento anterior.
- **Nova vigência** encerra a associação anterior no dia antes do novo início e
  cria outra linha de histórico atomicamente. A ação aceita associação ativa
  vencida ou já encerrada automaticamente depois do prazo. A equipe informa as
  datas e pode escolher um tipo ativo. Se o tipo tiver prazo e não for informada
  data final, o sistema calcula o fim inclusivo a partir da nova data inicial;
  um fim informado manualmente prevalece. Alterar o prazo do tipo não muda
  associações anteriores. O novo início não pode estar no futuro nem se
  sobrepor à vigência anterior.
- A tela distingue **Vigente**, **A iniciar**, **Vencida**, **Suspensa** e
  **Encerrada** usando o estado registrado e as datas de início/fim. A data final
  é inclusiva, como na verificação de elegibilidade da circulação. O dispatcher
  encerra automaticamente o estado no primeiro dia após o fim da vigência e o
  trigger grava a mudança no histórico. A repetição é idempotente; associações
  suspensas ou sem data final não são alteradas. O relatório conta como ativas
  somente associações dentro da vigência hoje.
- Uma associação vigente pode ter a circulação bloqueada sem ser suspensa nem
  encerrada. A equipe pode bloquear e liberar separadamente; o banco impede
  novos empréstimos, renovações, novas reservas e confirmação de reservas
  enquanto o bloqueio estiver ativo. Cada mudança registra operador, estado
  anterior e estado novo no histórico da associação. A regra é independente da
  configuração que exige associação vigente para emprestar.
- A ação **Histórico** registra criação, renovação, mudança de estado, tipo,
  vigência e demais campos alterados, com operador e horário. A trilha não copia
  observações nem outros valores pessoais. Para movimentos posteriores ao marco
  de ativação, cada evento preserva estado e datas de vigência anteriores/novas;
  o relatório consegue reconstruir o último estado conhecido na retirada.
  Eventos anteriores não são inventados: movimentos antes desse marco aparecem
  com situação histórica indisponível. Registros não podem ser excluídos;
  encerre a vigência para preservar a história.
- A elegibilidade é configurável nas regras da unidade **Biblioteca GEEF**.
  Hoje o projeto opera uma única unidade da Biblioteca; a opção exige ou não
  uma associação vigente para novos empréstimos e renovações.
- Não há mensalidade nem cobrança automática da associação.

## Segurança e dados

As tabelas negam acesso direto a `anon` e `authenticated`; Server Actions
verificam `pode_biblioteca` ou papel `bibliotecario` e executam RPCs com
`SECURITY DEFINER`, `search_path` restrito e checagem interna de acesso. O
histórico tem a mesma checagem e o perfil Livraria não pode consultá-lo. O
cadastro de tipo é opcional, então associações antigas continuam válidas e
aparecem como **Sem classificação**.

O endpoint `/api/admin/biblioteca/associados/exportar` é autorizado no servidor
e novamente pela função do banco. A função usa `SECURITY DEFINER` com
`search_path` restrito e paginação limitada; `anon` não pode executá-la.
`tests/sql/biblioteca-exportacao-associados.sql` cobre os limites de lote e
busca, RBAC para operador/consulta/Financeiro e o bloqueio ao anônimo.

As migrations de tipos, renovação, auditoria, carteirinha, bloqueio de
circulação e encerramento automático foram marcadas como `prepared_local`. Validar com
`npm run db:local:prepare`, `npm run db:local:reset`, `npm run db:local:test-rls`,
`npm run db:local:test-circulation-policy` e
`npm run db:local:test-reservation-policy`. O teste específico é
`npm run db:local:test-association-expiry`. Não aplicar ao Supabase remoto sem
passar pelo gate de migration e autorização operacional correspondente.
O intercâmbio de associados também é coberto por
`npm run db:local:test-associacao-import` e
`tests/biblioteca-association-import-route.test.ts`.
