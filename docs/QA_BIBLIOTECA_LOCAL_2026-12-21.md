# Evidência de QA local — Biblioteca

**Data:** 21/12/2026  
**Ambiente:** checkout local, Supabase Docker `geef-biblioteca-local` e runtime
`npm run dev:local:qa -- --port 3502`. As chaves foram lidas do stack local e
mantidas apenas no ambiente do processo. Nenhuma conta foi autenticada contra
o Supabase remoto.

## Fluxos verificados

- Login como `fixture-biblioteca@geef.local` com credencial de
  `.local-geef/QA_ACCOUNTS.md`.
- Rota `/admin/biblioteca/relatorios` em `390×844` e `1280×900`.
- Relatório com uma obra, um exemplar emprestado e um empréstimo em aberto
  criado pelo importador local (`QA-BIB-001`).
- Tabela móvel com área rolável de 608 px em viewport de 337 px, dica visível,
  região acessível por teclado (`tabIndex=0`) e foco confirmado. A dica fica
  oculta em desktop.
- Exportação `GET /api/admin/biblioteca/relatorios`: HTTP 200,
  `text/csv; charset=utf-8`, cabeçalho válido e linha `QA-BIB-001` presente.
- Matriz de acesso no browser local: `fixture-financeiro` abriu
  `/admin/financeiro/multas-biblioteca` e recebeu 403 ao pedir o CSV restrito à
  Biblioteca; `fixture-biblioteca` abriu o relatório e recebeu HTTP 200 no CSV.
- Para validar RBAC sem depender das flags, atribuí temporariamente o papel
  `perfil:bibliotecario` ao fixture Financeiro (cuja flag legada
  `pode_biblioteca` permaneceu falsa). O relatório abriu após autenticação. A
  atribuição foi removida por reimportação dos fixtures, que restaurou o acesso
  negativo original.
- Sem erros de página observados e sem overflow horizontal do documento.

Capturas locais, ignoradas pelo Git:

- `.local-geef/qa-biblioteca-relatorios-390x844.png`
- `.local-geef/qa-biblioteca-relatorios-1280x900.png`

## Gates executados

- `npm run db:local:import` — passou; 10 contas QA sintéticas e fixture de
  circulação importados.
- `npm run db:local:prepare` e `npm run db:local:reset` — passaram com 55
  migrations; inclui `get_my_system_permissions`.
- `npm run db:local:test-rls` — passou; inclui allowlist da conta local e
  isolamento por perfil, permissão derivada de papel RBAC e precedência de
  override negativo.
- `npm run type-check` — passou.
- `npm test` — 10 arquivos, 141 testes aprovados.
- `npm run build` — passou. O build ainda reporta avisos gerais de CSS e lint
  em outras áreas do projeto.
- `git diff --check` — passou antes dos commits.

## Limites desta evidência

- Esta rodada cobre Biblioteca e suas rotas de relatório, mais uma prova RBAC
  de acesso por papel. Não constitui QA visual de todos os fluxos de Livraria,
  Financeiro ou RBAC.
- O fixture de relatório é sintético e não prova os padrões operacionais da
  instituição.
- Continuam pendentes a decisão de exigir associação ativa, os valores
  institucionais de multas e os mapeamentos de conta contábil/centro de custo.
- Migrations e dados locais não foram aplicados ao Supabase remoto.

## Verificação posterior — concorrência e relatórios com volume

- Em 22/12/2026, `npm run db:local:test-concurrency` executou duas vezes com
  sessões PostgreSQL paralelas. A disputa do mesmo exemplar resultou em uma
  retirada válida; a cota de um empréstimo por pessoa bloqueou a segunda cópia;
  reservas concorrentes receberam posições FIFO 1 e 2.
- O teste restaurou o limite anterior e removeu as pessoas, obras, exemplares,
  empréstimos e reservas sintéticos. A consulta posterior confirmou ausência de
  registros temporários.
- `npm run qa:local:library-report-volume` autenticou como Biblioteca, inseriu
  205 empréstimos sintéticos, encontrou 200 linhas na lista resumida e 205 no
  CSV. Em viewport de 390 px, o documento não teve overflow e a tabela manteve
  uma região acessível por teclado com rolagem horizontal de 608 px.
- As capturas desktop/mobile ficam em `.local-geef/` e são ignoradas pelo Git.
  O script remove os dados e restaura a configuração de limite ao terminar.
- `npm run db:local:test-rls` voltou a passar após o teste de concorrência; o
  commit desta etapa contém o executor reproduzível e os comandos no tutorial.
- Duas devoluções simultâneas do mesmo empréstimo também foram serializadas: a
  primeira concluiu e despachou somente a primeira reserva; a segunda recebeu
  a validação de empréstimo já encerrado e a reserva seguinte ficou aguardando.

## Verificação posterior — navegação administrativa

- Em 22/12/2026, o smoke autenticado `npm run qa:local:library-module`
  verificou 16 rotas principais com `fixture-biblioteca`: HTTP 200, URL
  preservada, exatamente um `h1` visível e nenhuma exceção JavaScript.
- A verificação encontrou `/admin/biblioteca/acervo-digital` sem título
  principal. O cabeçalho foi adicionado ao gerenciador; a rota passou com
  `Acervo digital` na nova execução.
- As mesmas 16 rotas passaram em viewport de 390 px sem overflow horizontal do
  documento. As capturas desktop e móvel da tela de regras foram atualizadas.
- `npm test` passou com 314 testes em 39 arquivos e `npm run type-check`
  terminou sem erros.
- A cópia Docker local mantém taxa diária e teto de multa em zero e ainda não
  tem mapeamento financeiro da Biblioteca. São valores deliberadamente não
  definidos no fixture institucional; confirmar com a instituição antes de
  registrar recebimentos ou pagamentos em ambiente operacional.
- A migration `20261223290000_biblioteca_calendario_fechamentos.sql` foi
  aplicada no reset local. `npm run db:local:test-calendar` confirmou sugestão
  e ajuste transacional de vencimento em data fechada, além de negar leitura,
  escrita e cálculo de prazo ao perfil Livraria. Os testes SQL foram revertidos
  ao final; o recurso permanece `prepared_local`.

## Verificação posterior — filtros dos relatórios

- Autenticação como fixture `fixture-biblioteca` em servidor local na porta
  3504; a página mostrou os seletores de localização e assunto.
- As opções reais carregadas do fixture foram aplicadas simultaneamente. A
  rota renderizou sem erro do servidor ou exceção de página. O fixture atual
  tem uma obra e um exemplar, então os totais permaneceram em 1 ao filtrar;
  esse resultado não demonstra redução em acervo com múltiplas categorias ou
  localizações.
- Testes unitários cobrem propagação dos filtros para o CSV, validação de data
  e UUID e respostas HTTP 400/403/500. A rota CSV preserva as dimensões
  selecionadas.
- Os totais de reserva, associação e multas aparecem separados e continuam
  globais; o período restringe empréstimos, localização restringe exemplares
  e circulação, e assunto restringe obras, exemplares e circulação.

## Verificação posterior — consulta e operação do catálogo

- Em 22/12/2026, `npm run qa:local:library-module` passou com a conta local
  `fixture-biblioteca`: 39 grupos de verificação, sem exceções JavaScript.
- O fluxo autenticado confirmou a presença de **Adicionar fonte** na
  catalogação remota e **Adicionar anexo** no acervo digital para o perfil
  operador. As páginas protegidas de importação, o catálogo remoto, o acervo
  digital e as demais rotas da Biblioteca responderam conforme o smoke.
- A mesma execução enumerou 46 páginas administrativas, todas redirecionando
  sessão anônima ao login, e 15 handlers de API retornando HTTP 403 sem sessão.
- Uma tentativa anterior expirou ao abrir Cadastros. A repetição passou; uma
  navegação autenticada isolada a Cadastros também retornou HTTP 200 em 4,3 s,
  com título correto e sem erros de página. O primeiro timeout foi intermitente.
- Esta prova cobre o papel operador e sessões anônimas. Não demonstra ainda a
  matriz visual completa de um perfil com somente `pode_biblioteca_consultar`;
  os testes SQL de RBAC continuam sendo a prova local da separação de
  permissões no banco.

## Verificação posterior — tipos de associação

- `npm run db:local:prepare` encontrou 60 migrations e `npm run db:local:reset`
  aplicou a migration `20261221200000_biblioteca_tipos_associacao.sql` no
  Supabase Docker local.
- `npm run db:local:test-rls` passou após incluir criação e classificação de
  associação pelo perfil Biblioteca e negar consulta/criação de tipo ao perfil
  Livraria. O SQL também confirma que desativar um tipo o remove das opções
  ativas e preserva a classificação dos registros históricos.
- No navegador autenticado com fixture local, criei um tipo, associei uma
  pessoa elegível a esse tipo e confirmei o nome na lista. Não houve exceção de
  página. Depois, `npm run db:local:import` restaurou os fixtures e removeu os
  registros temporários criados pelo fluxo.
- A migration segue `prepared_local`; não foi aplicada ao projeto remoto.

## Verificação posterior — renovação manual

- A migration `20261221210000_biblioteca_renovar_associacao.sql` foi incluída
  no reset local. O teste SQL verifica troca atômica de vigência, encerramento
  da anterior na véspera, uma única associação ativa, rejeição de sobreposição
  e início futuro, preservação de estado após rejeição e bloqueio do perfil
  Livraria.
- No navegador, criei tipo e associação QA, iniciei nova vigência e confirmei
  que as duas linhas históricas permaneceram na lista e a mensagem de sucesso
  apareceu. O navegador não observou exceções; os dados temporários foram
  removidos com nova importação dos fixtures.

## Verificação posterior — relatório imprimível

- Com filtros reais carregados do fixture local, a rota
  `/admin/biblioteca/relatorios/imprimir` abriu sem erro e exibiu a lista de
  empréstimos correspondente.
- Chromium local produziu PDF A4 de 132.986 bytes. No modo de impressão, o
  relatório ficou visível e os controles de navegação/impressão foram ocultos;
  não houve exceção de página.
- O PDF de QA permanece em `.local-geef/qa-biblioteca-report.pdf`, ignorado pelo
  Git. A rota do projeto mostra a versão HTML e delega o arquivo PDF ao diálogo
  de impressão do navegador.

## Verificação posterior — definições de relatório salvas

- Bibliotecário QA salvou uma definição com localização e assunto, e a tabela
  mostrou ambos os critérios.
- **Executar** reaplicou os dois IDs na URL do relatório. **Excluir** removeu a
  definição; não houve exceções de página.
- O teste SQL comprovou leitura da definição pelo criador e invisibilidade para
  o perfil de Financeiro, além de validar RLS no reset completo local.

## Verificação posterior — busca indexada do catálogo

- O reset completo criou os índices trigram e a função de busca por trecho.
- SQL como `anon` encontrou o fixture por autor e confirmou que `%` digitado é
  tratado literalmente. A página pública filtrou por `Equipe QA` e mostrou a
  obra correspondente, com HTTP 200 e zero exceções no Chromium.

## Verificação posterior — hub de Sistema

- O usuário bibliotecário abriu `/admin/biblioteca/sistema`; a página mostrou
  as regras ativas e links de operação, relatórios, inventário, catálogo e
  associações. Texto de backup e infraestrutura ficou visível; zero exceções.

## Verificação posterior — histórico de inventários

- Bibliotecário QA iniciou uma sessão sintética e filtrou por estado e data; a
  sessão apareceu no resultado.
- Página acima do total foi limitada à última página. Data impossível exibiu
  mensagem de validação sem exceções no Chromium.

## Verificação posterior — identificadores alternativos

- O bibliotecário adicionou um ISSN secundário à obra sintética e o removeu
  pela tela de identificadores; o teste SQL também negou a gravação pela
  Livraria.
- A busca pública encontrou a obra pelo ISSN e exibiu o valor na ficha, com
  HTTP 200 e zero exceções no Chromium.

## Verificação posterior — escopo do snapshot de inventário

- A migration validou snapshot de QA com localização e assunto, gravou ambos
  no histórico e comparou o total com os exemplares elegíveis.
- A interface oferece os dois filtros e mostra o escopo na lista e no detalhe;
  sem seleção mantém o snapshot geral.
- Chromium criou um snapshot restrito com uma localização e um assunto, mostrou
  o escopo no detalhe e listou a sessão com um exemplar elegível; zero erros de
  página. As sessões criadas ficam apenas no banco sintético local.
- O teste SQL também restringiu o snapshot por situação `emprestado` e
  comparou o total com a consulta completa dos filtros combinados.

## Verificação posterior — exportação de reconciliação

- A rota autenticada exporta cabeçalho de escopo e resultados do inventário em
  CSV UTF-8, neutraliza fórmulas e devolve 403 sem permissão. O teste de rota e
  o teste browser local foram executados sem alterar itens do snapshot.

## Verificação posterior — composição de datasets do relatório

- O Chromium selecionou indicadores gerais e empréstimos atrasados; os demais
  conjuntos foram ocultados e a composição foi preservada no link de impressão.
- Uma definição pessoal foi salva e reaberta com os mesmos conjuntos. O teste
  SQL confirmou a persistência e rejeitou um identificador de dataset não
  permitido.
- CSV exporta apenas os grupos selecionados e restringe linhas atrasadas ao
  conjunto correspondente. Build, TypeScript e suíte de 173 testes passaram.

## Verificação posterior — seleção de métricas

- O catálogo de métricas pode ser filtrado independentemente dos datasets. A
  seleção é persistida junto à definição pessoal, validada por whitelist no
  banco e aplicada ao CSV e à impressão.
- Chromium confirmou também a composição vazia, persistindo `metrics=` sem
  exibir cartões numéricos. TypeScript, build e 175 testes passaram.
- Fórmulas derivadas configuradas pelo operador continuam pendentes; a etapa
  cobre composição das métricas existentes e mantém esse limite documentado.

## Verificação posterior — proporções derivadas

- O relatório calcula disponibilidade, proporção reservada e proporção de
  empréstimos atrasados com arredondamento de uma casa decimal e denominador
  zero tratado como `0%`. Os cálculos puros têm cobertura de teste.
- A whitelist da migration e o teste SQL local incluem os novos identificadores
  derivados; TypeScript, build, Chromium e suíte de 178 testes passaram.

## Verificação posterior — autoridade de idiomas do catálogo

- O cadastro controlado de idiomas aparece em `/admin/biblioteca/cadastros`;
  o idioma ativo é selecionável na criação e edição de obra.
- O Chromium local atualizou a obra sintética para Português e confirmou que a
  busca pública por idioma encontra a obra e mostra `Idioma: Português`.
- O teste SQL autenticado confirmou leitura pelo perfil Livraria e bloqueou
  escrita desse cadastro. Também confirmou gravação normalizada pela RPC da
  Biblioteca e busca pública anônima pelo idioma.
- O importador de QA repõe o idioma Português após limpar as tabelas locais.
  Reset completo com 70 migrations, import e teste RLS passaram; TypeScript,
  build e 179 testes unitários passaram.
- A migration segue apenas no banco Docker local; nada foi aplicado ao projeto
  Supabase remoto.

## Verificação posterior — fórmulas configuráveis dos relatórios

- A DSL aritmética calcula somente expressões com métricas numéricas permitidas,
  operadores `+`, `-`, `*`, `/` e parênteses. O limite é de cinco fórmulas, 50
  caracteres por nome e 200 por expressão; sintaxe desconhecida e divisão por
  zero são rejeitadas.
- Chromium confirmou cálculo na página, exportação CSV, salvamento e reabertura
  da definição pessoal e presença na versão para impressão. A fixture de QA
  mostrou resultado zero com os valores locais disponíveis.
- O teste SQL verifica persistência permitida e rejeita expressão fora da
  gramática; as definições seguem protegidas pela política RLS de propriedade.
- Reset local com 71 migrations, import e teste RLS passaram. TypeScript, build
  de produção e 183 testes unitários passaram.
- A migration permanece somente no Postgres Docker local.

## Verificação posterior — séries bibliográficas

- Série controlada é selecionável nos formulários de obra e mantida nos
  cadastros do catálogo; a associação textual histórica é sincronizada com ID.
- O teste SQL cobre acesso compartilhado de leitura pela Livraria, bloqueio de
  escrita pela Livraria, gravação pela RPC da Biblioteca e busca anônima por
  série.
- Chromium confirmou seleção e exibição de série na ficha pública após busca.
- O reset local com 72 migrations, import, RLS, TypeScript, build e testes
  unitários passaram. Nenhuma migration foi aplicada remotamente.

## Verificação posterior — agregação ad hoc dos relatórios

- O operador pode agrupar obras e exemplares por assunto, tipo de material,
  coleção, idioma, série, localização ou situação. O banco recebe somente IDs
  de dimensão permitidos e aplica filtros de assunto/localização.
- O Chromium confirmou associação de série e, para agregações, a integração
  com exibição, CSV, impressão e definição pessoal. O teste SQL valida resultado
  por tipo de material, privacidade e whitelist da dimensão salva.
- Reset local com 73 migrations, import e teste RLS passaram. TypeScript, 186
  testes unitários e build de produção passaram; nenhuma alteração remota.

## Verificação posterior — auditoria de associações

- A criação, mudança de tipo, vigência e status geram eventos com operador,
  horário e nomes dos campos alterados. Valores de observação não são copiados
  para o log; associações não podem ser apagadas.
- RPC e histórico são protegidos pelo acesso da Biblioteca; teste SQL confirmou
  que Livraria não consulta os eventos. Associações antigas recebem evento de
  referência com os dados conhecidos na implantação, sem reconstrução inventada
  de alterações passadas.
- Reset local com 74 migrations, import e teste RLS passaram. Chromium confirmou
  criação e leitura do evento no histórico autenticado; 187 testes, type-check e
  build de produção passaram. Nenhuma alteração remota.

## Verificação posterior — tendências mensais de circulação

- A nova série agrega retiradas e devoluções pela data do evento, preserva
  meses sem movimento, aceita filtros de assunto/localização e limita a consulta
  a 60 meses. Sem datas, retorna os 12 meses recentes.
- A tendência é um dataset independente na tela, impressão, CSV e definições
  salvas. RLS valida o acesso da Biblioteca e nega o perfil Livraria.
- Reset local com 75 migrations, import, teste RLS, Chromium, type-check, build
  e testes unitários passaram; nenhuma alteração remota.

## Verificação posterior — vigência padrão por tipo de associação

- O tipo aceita vigência de 1 a 3650 dias ou permanece sem prazo. Associação e
  renovação calculam um fim inclusivo quando não há fim manual; um fim manual
  prevalece e mudanças futuras no tipo não reescrevem o histórico.
- A regra que exige associação vigente para empréstimo permanece configurável
  na única unidade atual, Biblioteca GEEF. RLS cobre os perfis autorizados e os
  testes SQL confirmam o cálculo de adesão/renovação em 30 dias.
- Reset local com 76 migrations, import e teste RLS passaram. Chromium confirmou
  vigência inclusiva de 30 dias, fim manual prevalecendo e criação/renovação
  transacionais. 191 testes unitários, type-check e build passaram; dados
  sintéticos foram restaurados e nenhuma alteração remota foi feita.

## Verificação posterior — assinaturas e fascículos seriados

- Assinaturas referenciam título bibliográfico compartilhado e periodicidade
  configurável. Previsões têm horizonte limitado e repetição idempotente.
- Receber fascículo é transacional: registra operador/horário, cria exemplar
  ligado à obra e impede processar o fascículo novamente. RLS nega escrita e
  leitura à Livraria; Server Actions exigem `pode_biblioteca`.
- Reset local com 77 migrations, import e teste RLS passaram; 195 testes,
  type-check e build de produção passaram. A migration permanece local e não
  foi aplicada ao Supabase remoto.

## Verificação posterior — ciclo auditado dos periódicos

- Encerramento de assinatura impede novas previsões. Cancelamento só aceita
  fascículo previsto; ambos exigem motivo e registram operador e horário.
- O teste SQL cobre cancelamento/encerramento, idempotência, calendário de fim
  de mês, recebimento duplicado e isolamento da Livraria. Reset local com 79
  migrations, import e RLS passaram. Type-check e 198 testes
  passaram. Nenhuma migration remota foi aplicada.

## Verificação posterior — edição e acompanhamento de seriados

- A atualização de contrato, periodicidade e fornecedor registra motivo e
  preserva fascículos já previstos. A visão de acompanhamento agrega previstos,
  atrasados, recebidos e cancelados por assinatura.
- O teste SQL cobre edição auditada, cálculo dos agregados e negação de leitura
  pela Livraria. Reset local com 79 migrations, import e RLS passaram; type-check
  e 198 testes passaram e o build de produção concluiu. Chromium autenticado
  com fixture Supabase local criou assinatura e recebeu fascículo sem erros de
  JavaScript. Nenhuma migration remota foi aplicada.

## Verificação posterior — pontualidade por fornecedor

- A nova agregação calcula fascículos esperados, recebidos, pendentes, atrasados,
  taxa de recebimento e atraso médio/mediano, sem incluir cancelamentos no
  denominador. Datas de filtro são aceitas pelo RPC.
- O teste SQL verifica a taxa, os desvios e o bloqueio da Livraria. Reset local
  com 80 migrations, import e RLS passaram; type-check, build e 198 testes
  passaram. Chromium confirmou o painel por fornecedor e estado vazio sem erros
  de JavaScript. Nenhuma migration remota foi aplicada.

## Verificação posterior — período da pontualidade

- O formulário filtra o relatório por data prevista inclusiva, valida datas
  inexistentes e impede intervalo invertido. A listagem operacional permanece
  integral.
- O teste unitário cobre validação dos filtros e o teste SQL limita os dados
  agregados. Type-check, build, 200 testes e RLS passaram; Chromium confirmou
  filtros persistidos na URL e sem erro de JavaScript.

## Verificação posterior — exportação da pontualidade

- A exportação CSV usa a mesma janela temporal da tela, exige acesso da
  Biblioteca, não armazena cache e neutraliza fórmulas de planilha.
- Testes cobrem autorização (inclusive bloqueio antes de consultar o banco),
  filtro, cabeçalhos de download e neutralização de fórmulas. Type-check,
  build de produção e 204 testes passaram. A etapa não altera SQL/RLS; o último
  reset local de 80 migrations e o teste RLS já haviam passado na etapa de
  filtros. A resposta CSV foi validada pelo teste de rota; sessão visual real
  não foi repetida nesta etapa.

## Verificação posterior — circulação por vigência de associação

- O conjunto opcional de relatório agrupa empréstimos conforme as datas de
  vigência cadastradas para a associação na retirada e informa empréstimos,
  pessoas, devolvidos, abertos e atrasados. O mesmo filtro de período,
  localização e assunto vale na tela, impressão e CSV.
- O histórico atual não guarda valores anteriores do status da associação;
  portanto não se infere suspensão histórica. O indicador mede apenas vigência
  pelas datas registradas.
- A migration `20261221410000` foi aplicada no reset local de 81 migrations.
  O importador prepara pessoas sintéticas com e sem associação para o relatório.
  O teste SQL validou agregados, período inválido e bloqueio à Livraria; reset,
  import e RLS passaram. Type-check, build de produção e 205 testes passaram.
- Chromium autenticado localmente exibiu o conjunto e baixou CSV com HTTP 200,
  filtros de data e sem erros de JavaScript. Nenhuma migration remota foi
  aplicada.

## Verificação posterior — carteirinha de associado

- Cada associação existente recebeu código único `GEEF-BIB-########`, gerado
  pelo banco e imutável. A nova vigência recebe outro código. A equipe pode
  imprimir nome, tipo, estado, datas e código Code 39; a busca da lista aceita
  o código digitado. Leitura com dispositivo físico não foi testada.
- Reset com 82 migrations e import passaram. O teste SQL validou código
  atribuído, busca por código, tentativa de alteração negada e isolamento do
  módulo; type-check, build e 205 testes passaram.
- Chromium local autenticado abriu a carteirinha HTTP 200, confirmou o código,
  SVG Code 39, visibilidade no modo de impressão e busca do associado pelo
  código digitado. Sem erros de JavaScript; nenhuma migration remota foi
  aplicada.

## Verificação posterior — cruzamento financeiro da circulação

- A migration `20261221430000` adicionou agregados de multas e recebimentos
  conciliados no razão ao relatório, CSV e impressão. O período limita geração
  pela data da multa e recebimentos pela data do movimento; localização e
  assunto seguem a obra do empréstimo de origem.
- Reset local aplicou as 83 migrations. `db:local:test-rls` confirmou multa
  gerada, recebimento único no razão, leitura agregada pelo perfil Biblioteca e
  bloqueio para Livraria. Os dados do teste SQL foram revertidos.
- Chromium local autenticado abriu relatório, CSV e impressão com HTTP 200 e
  sem erros de JavaScript. O fixture atual não tem multa persistida, portanto a
  renderização mostrou zeros; os valores positivos foram verificados pelo teste
  SQL transacional. Nenhuma migration remota foi aplicada.

## Verificação posterior — carteirinha em nova reserva

- `/admin/biblioteca/reservas/nova` localizou `GEEF-BIB-00000001` e selecionou
  `Leitor Associado QA` com HTTP 200, associação vigente e nenhuma exceção no
  Chromium. A validação de identidade reutiliza a Server Action já protegida
  para o perfil Biblioteca; a elegibilidade do empréstimo permanece no RPC de
  circulação.

## Verificação posterior — exportação de catálogo

- As rotas autenticadas de bibliografia e exemplares devolveram HTTP 200 e
  `text/csv; charset=utf-8`. O CSV bibliográfico exportou autoridades e códigos
  do acervo; o CSV de exemplares incluiu `QA-BIB-001`. Tipo desconhecido
  retornou HTTP 400. A consulta pagina todos os registros e a saída neutraliza
  fórmulas de planilha.
- O intercâmbio CSV de bibliografia e exemplares também tem importação validada
  com prévia e permissões próprias. Para associados, a etapa seguinte adicionou
  importação adaptada à fronteira Pessoas/Associação, documentada e coberta em
  `docs/QA_BIBLIOTECA_IMPORTAR_ASSOCIACOES_2026-12-22.md`.

## Verificação posterior — estado da associação na retirada

- A migration `20261221440000` grava baseline e snapshots antigos/novos de
  estado e vigência sem copiar observações. O relatório usa o snapshot mais
  recente até a data da retirada e identifica como indisponíveis movimentos
  anteriores ao baseline.
- O teste SQL local verifica grupo vigente, mudança para suspenso refletida na
  retirada, registro dos valores anterior/novo, grupos vazios e bloqueio da
  Livraria. O histórico de antes da ativação não é reconstruído.

## Suíte integrada local — 22/12/2026

- `npm run qa:local:library-suite` agora coordena a validação local em uma
  sequência reproduzível, sem reset, reimportação de fixtures ou acesso remoto.
- Nesta rodada, os 11 testes SQL/RLS/concorrência, os 336 testes Vitest, o
  type-check e os dois fluxos de navegador passaram. O smoke autenticado
  cobriu 26 rotas, incluindo catálogo, detalhe/JSON-LD, RSS, área administrativa,
  razão e painel Financeiro e portal do leitor; o teste de volume conferiu 200
  linhas na tela e 205 no CSV em viewport móvel.
- O comando requer o container PostgreSQL local, as contas sintéticas locais e
  o servidor QA ativo na porta 3501 (ou em `GEEF_LOCAL_QA_PORT`). Ele interrompe
  a execução ao primeiro passo com falha.
- Nenhuma migration foi aplicada ao Supabase remoto. Valores e classificações
  financeiras institucionais continuam fora do fixture sintético.

## Proteção das origens no razão — 22/12/2026

- A migration `20261223390000_financeiro_proteger_origens_razao.sql` foi
  aplicada diretamente ao PostgreSQL Docker local; a policy permite lançamento
  manual sem origem e rejeita tentativa de preencher a origem da Biblioteca.
- `npm run db:local:test-rls` passou após a migration: o Financeiro não consegue
  inserir origem manualmente, enquanto as RPCs de venda da Livraria, multa e
  pagamento de aquisição continuam gravando referências idempotentes. O SQL de
  QA executa em transação e reverte os registros.
- A migration está no manifesto local como `prepared_local`. Não foi aplicada
  nem verificada no banco remoto.

## Razão financeiro por origem — 22/12/2026

- O Financeiro identifica lançamento manual, Biblioteca e Livraria, com filtros
  também disponíveis para Eventos e Tarefeiros. O smoke autenticado percorreu o
  painel e o razão com filtro de origem, validou as opções e conferiu a largura
  móvel. Criou uma venda sintética pela RPC real da Livraria, confirmou a origem
  e o rótulo no razão, abriu o detalhe integrado somente leitura e removeu
  produto e movimentos temporários no `finally`.
- Movimentos com `origem_id` são apresentados como integrados e não recebem
  ação de edição na lista nem formulário de alteração/exclusão no detalhe. As
  Server Actions filtram `origem_id IS NULL` e retornam falha quando nenhuma
  linha manual foi alterada.
- Os testes Vitest cobrem rótulos, validação dos filtros, consulta por origem e
  proteção das ações de update/delete. O teste SQL cobre imutabilidade de uma
  venda integrada. A consulta após o smoke confirmou que nenhum registro
  `QA origem financeira` permaneceu no banco.

## Intercâmbio CSV de capas — 22/12/2026

- A migration `20261223400000_biblioteca_csv_capas.sql` acrescenta `capa_url`
  ao round-trip bibliográfico, preserva a capa ao criar obra a partir de um
  registro compartilhado e rejeita origens fora do allowlist no RPC.
- O smoke autenticado cobriu prévia, importação, exportação e rejeição de URL
  inválida. A suíte integrada passou em 15 comandos, 337 testes e 30 rotas;
  as contagens de obras/catálogos CSV temporários e vendas sintéticas ficaram
  em zero após a limpeza.
- A migration foi aplicada apenas ao PostgreSQL Docker local. O projeto remoto
  não foi acessado nem alterado.

## Mapeamentos financeiros da Livraria e Biblioteca — 22/12/2026

- O smoke autenticado criou conta de receita e centro de custo temporários,
  salvou o mapeamento pela tela Financeiro e confirmou que a venda da RPC da
  Livraria recebeu ambos os IDs no razão.
- A configuração anterior foi restaurada e as contagens de contas, centros,
  vendas, obras e lançamentos sintéticos após a limpeza ficaram em zero.
- A validação usa dados contábeis sintéticos; receita e centro oficiais ainda
  dependem da definição institucional. Não houve escrita remota.
- Na mesma rodada, o smoke autenticado gravou as configurações sintéticas de
  receita das multas e despesa das aquisições da Biblioteca. As classificações
  anteriores foram restauradas com as da Livraria após o teste.

## Estabilização do QA integrado — 22/12/2026

- Uma execução fria excedeu o limite anterior de cinco segundos ao consultar a
  primeira rota do servidor QA. O pré-check agora aguarda até 30 segundos para
  permitir a compilação inicial do Next.js. O smoke de rotas também tenta uma
  recarga uma vez quando `page.goto` não fornece resposta HTTP; a rota ainda
  precisa responder 200 na recarga para a verificação passar.
- A suíte integrada passou nas 15 etapas depois das alterações: 11 verificações
  SQL/RLS/concorrência, 43 arquivos Vitest com 337 testes, type-check, 30 rotas
  autenticadas e teste de volume (200 linhas na tela, 205 no CSV, sem overflow
  horizontal em 390 px).
- A falha fria inicial foi reproduzida no pré-check e desapareceu com o limite
  ampliado. Não houve erro de rota no smoke após o Next.js terminar a compilação.
- O ajuste foi registrado no commit `273c2b7`. A execução ficou limitada ao
  Supabase Docker local e não leu nem escreveu no projeto remoto.

## RBAC de consulta no catálogo digital e suíte completa — 22/12/2026

- `npm run qa:local:library-consult-only` autenticou a fixture da Biblioteca
  com override RBAC temporário: consulta permitida e operação negada. As telas
  de catalogação remota e acervo digital abriram sem cadastro de fonte, criação
  de obra, upload, publicação ou exclusão; o POST autenticado de upload retornou
  HTTP 403.
- O script capturou os overrides prévios, removeu os temporários em `finally` e
  a consulta posterior no PostgreSQL confirmou zero overrides de consulta ou
  operação para a fixture.
- `npm run qa:local:library-suite` passou 21 comandos: testes SQL/RLS,
  concorrência, 53 arquivos Vitest com 364 testes, type-check, smoke autenticado
  de 39 grupos (46 páginas e 15 APIs negadas anonimamente), consulta-only e QA
  de volume. O relatório teve 205 linhas nos CSVs e não apresentou overflow em
  viewport de 390 px.
- Execução restrita ao Supabase Docker local. Nenhuma migration, conta ou dado
  foi alterado no projeto remoto.
