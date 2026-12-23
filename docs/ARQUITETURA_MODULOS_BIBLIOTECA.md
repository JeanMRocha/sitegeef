# Arquitetura modular: Biblioteca, Livraria e domínios compartilhados

## Objetivo

Implementar um módulo independente de Biblioteca no GEEF, manter seus limites
de negócio claros e permitir evolução de Livraria, Pessoas, Finanças e RBAC sem
duplicar identidade ou misturar regras institucionais.

Este documento é o mapa vivo das próximas etapas. As migrations novas são
validadas no banco local; nenhuma delas foi aplicada ao Supabase remoto.
Para acompanhar a cobertura funcional do SLiMS 9 Bulian por módulo e as
adaptações intencionais do GEEF, consulte
[`SLIMS9_CAPACIDADES_GEEF.md`](SLIMS9_CAPACIDADES_GEEF.md).

## Limites de domínio

### Pessoas e associação

- `pessoas` continua sendo o cadastro de identidade compartilhado.
- `pessoa_vinculos` representa vínculos institucionais genéricos do GEEF, como
  voluntário ou tarefeiro. Não representa inscrição ou associação à Biblioteca.
- A associação institucional do GEEF e a associação de leitor da Biblioteca
  devem ter registros, estados, vigências e regras próprios, relacionados ao
  mesmo `pessoa_id`.
- `biblioteca_associacoes` mantém o histórico de adesões e permite uma única
  adesão ativa por pessoa. O cadastro contém vigência, estado e observação;
  não presume mensalidade. A regra de elegibilidade é definida na configuração
  própria da Biblioteca GEEF. Cada adesão recebe um código de carteirinha
  sequencial imutável; a nova vigência é outro registro e recebe novo código.
- `biblioteca_associacao_eventos` registra criação e mudanças de cada adesão
  com operador, horário e nomes dos campos alterados. O log não armazena valores
  de observação, não pode ser consultado pela Livraria e impede apagar a adesão.
- `biblioteca_tipos_associacao` mantém classificações locais opcionais. Um
  tipo pode definir uma vigência padrão em dias, aplicada somente quando uma
  associação nova ou renovada não informa fim manual. O tipo não define
  cobrança nem elegibilidade; desativá-lo preserva a classificação histórica.
- Renovação manual encerra a vigência anterior no dia anterior à nova e cria
  outro registro na mesma transação; a equipe informa as datas. O dispatcher
  agenda o encerramento automático depois do último dia inclusivo da vigência,
  preservando estado anterior, novo estado e horário no histórico.
- A equipe da Biblioteca consulta apenas nome e estado da pessoa pelas RPCs
  autorizadas. O acesso geral a dados pessoais continua sob o controle do
  módulo Pessoas.
- Empréstimo exige pessoa ativa. Regras de elegibilidade por associação ficam
  no serviço de domínio da Biblioteca, sem alterar o cadastro da pessoa. O
  RPC transacional de empréstimo valida essa regra e a mesma política é usada
  ao confirmar uma reserva.
- A exigência de associação vigente para empréstimo é configurável nas regras
  da unidade Biblioteca GEEF. O runtime atual tem uma única unidade; uma
  expansão para filiais requer associar exemplares, membros e regras a cada
  unidade antes de declarar elegibilidade multiunidade.
- O leitor autenticado com pessoa vinculada pode criar e cancelar as próprias
  reservas; a fila e as operações de equipe usam RPCs distintas.

### Biblioteca

- É responsável pelo catálogo bibliográfico, exemplares físicos, fila de
  reservas, empréstimos, devoluções e condições de conservação.
- O exemplar é a unidade rastreável. ISBN identifica edição; código interno
  identifica cada cópia.
- Empréstimo, devolução e reserva são operações transacionais com bloqueio das
  linhas de exemplar, obra e fila relevantes.
- Controle de acesso usa `pode_biblioteca` ou perfil `bibliotecario`, com RLS
  como segunda barreira.

### Livraria

- É responsável por produtos para venda, saldo de estoque, movimentos de
  entrada/saída, formas de pagamento e relatório de vendas.
- A venda movimenta estoque e registra o movimento na mesma transação.
- Perdas, danos, doações, entradas e transferências têm regras explícitas de
  sinal de estoque. Estoque não pode ficar negativo.
- Controle de acesso usa `pode_livraria` ou perfil `livraria`, com RLS.

### Catálogo compartilhado

`catalogo_livros` é o registro bibliográfico mestre compartilhado. A migração
preenche `livro_id` em `obras` e `produtos_livraria`, preservando seus IDs e
históricos operacionais. ISBN normalizado é a chave preferencial; sem ISBN, a
chave usa título e autor. As tabelas legadas ainda espelham campos para
compatibilidade; RPCs de criação e atualização propagam as mudanças. Produto de
venda e exemplar de empréstimo continuam sendo unidades operacionais distintas.

### Finanças

- `movimentos_financeiros` é o razão geral usado pelo módulo Financeiro.
- `movimentos_livraria` registra operação de estoque/venda e ainda não é o
  razão financeiro. `biblioteca_multas` registra cobranças do subledger da
  Biblioteca.
- As origens financeiras com produtores implementados são `biblioteca` e
  `livraria`; cada registro integrado recebe referência idempotente ao evento
  de origem. Tarefeiros e eventos/ações ainda não têm produtor financeiro,
  subledger nem RPC transacional neste checkout, então não aparecem como filtros
  disponíveis do razão. Seus rótulos continuam reconhecíveis caso haja histórico
  importado. Antes de habilitar cada origem, o respectivo módulo precisa definir
  seu subledger, aprovação, mapeamento contábil e gravação atômica no razão.
- Não lançar uma venda ou pagamento duas vezes. A integração precisa de uma
  chave única de origem e de uma transação que grave o subledger e o lançamento
  financeiro.
- Inserção direta pelo Financeiro cria somente movimento manual sem origem. O
  vínculo `(origem_modulo, origem_tipo, origem_id)` é gravado pelas RPCs
  transacionais do módulo responsável, impedindo que um operador declare uma
  origem alheia e transforme o lançamento em imutável.
- Venda paga da Livraria agora gera lançamento `venda_livraria` no razão na
  mesma transação, identificado por `(origem_modulo, origem_tipo, origem_id)`.
  O índice único evita duplicação e lançamentos originados por módulo ficam
  imutáveis no CRUD financeiro. A conta contábil permanece sem atribuição até
  decisão institucional. Vendas pendentes podem ser recebidas depois pela
  Livraria; a confirmação atualiza a venda e cria o lançamento de origem única
  no razão na mesma transação. O Financeiro pode mapear uma conta de receita e
  um centro de custo pela tela de integração; a alteração classifica registros
  anteriores e futuros sem conceder acesso financeiro à Livraria.
- Multas só são geradas quando a taxa diária é maior que zero. O teto zero
  significa sem teto. A devolução atrasada registra a cobrança no subledger da
  Biblioteca. Cada pagamento integral ou parcial tem trilha imutável por valor,
  forma, operador e horário e cria um movimento único no razão; a multa só muda
  para paga quando o saldo chega a zero. A chave de idempotência evita duplicar
  uma submissão repetida, e cada parcela mantém sua própria origem conciliável.
- O módulo Financeiro exige `pode_financeiro` ou perfil `financeiro` em todas as
  Server Actions e no RLS de lançamentos, plano de contas e centros de custo.

### Usuários e RBAC

- Supabase Auth autentica a pessoa usuária; `usuarios_sistema` mantém o perfil e
  permissões atuais para compatibilidade.
- `rbac_roles`, `rbac_permissions`, `rbac_user_roles` e
  `rbac_permission_overrides` armazenam múltiplas atribuições e exceções; a
  função `has_system_permission` combina RBAC e flags legadas. Atribuições e
  overrides usam RPCs administrativos que registram mudanças em
  `rbac_audit_log`. O detalhe de usuário permite atribuir papéis, configurar
  exceções e consultar as dez mudanças recentes.
- `pode_administrar_usuarios` protege a página, as Server Actions e as RPCs de
  gestão RBAC. O perfil legado `administrador` mantém compatibilidade; outros
  usuários podem receber essa capacidade por papel ou exceção explícita, com as
  alterações registradas na auditoria existente.
- Nos guards de módulo, a resposta de `has_system_permission` prevalece sobre
  flags e perfis legados, inclusive quando um override explícito nega acesso.
  A compatibilidade por perfil só é usada se a RPC RBAC ainda não estiver
  disponível.
- Administradores podem criar e editar papéis personalizados em
  `/admin/usuarios/papeis`, atribuindo somente permissões do catálogo. Papéis de
  sistema não são editáveis e papel com atribuição não pode ser excluído; as
  mudanças em papéis e atribuições ficam na auditoria RBAC.
- Cada faixa de aprovação de aquisições cria uma permissão RBAC própria no
  módulo Biblioteca. A administração de usuários configura nome/limite e atribui
  a permissão aos papéis; a RPC da Biblioteca seleciona a menor faixa que cobre
  o total de itens mais frete e exige também a permissão geral de aprovação.
  Nenhuma faixa é criada por padrão. O Financeiro pode configurar orçamento por
  período/centro de custo; cada aprovação reserva o total, pagamentos conciliam
  a reserva e cancelamento libera o saldo não pago. Sem orçamento aplicável,
  não há limite presumido. Período/centro ficam protegidos após compromisso.
- Acesso é validado na página, em cada Server Action e na política RLS/RPC.
  Clientes `service_role` ficam limitados a leituras cacheadas no servidor;
  mutações usam sessão autenticada e operações transacionais.

## Entregas já concluídas

1. Banco Supabase local isolado, snapshot sanitizado e seis perfis fixture de
   QA; o número total de contas importadas também inclui identidades sanitizadas
   preservadas do snapshot.
2. Verificação de permissões repetida nas Server Actions de Biblioteca e
   Livraria.
3. RLS em catálogo, exemplares, empréstimos, reservas, produtos e movimentos.
4. RPCs transacionais para empréstimo, devolução, reserva e movimento de
   estoque.
5. Cadastro, histórico, tipo opcional e renovação manual de associações. Não há
   mensalidade embutida; a exigência de associação ativa para empréstimo é
   configurável.
6. Razão financeiro com origem idempotente para vendas pagas da Livraria.
7. Papéis múltiplos, exceções auditadas e tela de gestão RBAC.
8. Testes locais SQL para hierarquias, FIFO, estoque, reservas do leitor e
   auditoria RBAC.
9. Auditoria automática de criação, alteração e devolução de empréstimos,
   disponível à equipe da Biblioteca no detalhe do registro.
10. Configuração administrativa do prazo padrão, limite de renovações e
    exigência de associação ativa; renovação transacional respeita o limite e
    registra a alteração na auditoria.
11. Relatório protegido de acervo, circulação, empréstimos atrasados, fila de
    reservas e associações ativas, com exportação CSV protegida.
12. Multas de atraso configuráveis, cobrança vinculada à devolução e recebimento
    integrado ao razão; o leitor vê somente suas próprias cobranças.
13. A UI recebe permissões efetivas de RBAC em uma chamada ao RPC; override
    negativo prevalece sobre permissões legadas e a mudança tem teste SQL.
14. Auditoria de associações preserva os campos alterados, operador e horário;
    associação e log não podem ser excluídos e o acesso ao histórico é isolado
    para o módulo Biblioteca.
15. Serial Control administra assinaturas recorrentes e previsões de fascículos;
    edição, encerramento e cancelamento têm motivo auditado; relatório resume
    previsões, atrasos, recebimentos e cancelamentos; o recebimento registra
    operador/data e cria exemplar numa transação. Livraria não lê nem altera.
16. A gestão de usuários pode ser delegada por permissão RBAC nomeada; a camada
    SQL, as ações e o layout administrativo aplicam a mesma regra, preservando
    o perfil legado de administrador.
17. A Biblioteca recebe e fornece consultas P2P compatíveis com SLiMS. Fontes
    externas ficam em allowlist administrativa com RLS; consultas HTTPS fixam
    IP público, recusam destinos privados e redirecionamentos, limitam resposta
    e exibem registros para revisão antes da criação.
18. `npm run db:local:test-concurrency` usa sessões PostgreSQL paralelas para
    validar exemplar único, limite por pessoa, posições FIFO e devolução
    idempotente sob concorrência.
19. `npm run qa:local:library-report-volume` verifica relatório autenticado
    com 205 empréstimos: 200 linhas na tela, 205 no CSV e tabela rolável em
    viewport móvel de 390 px.
20. `npm run qa:local:library-module` autentica como fixture Biblioteca e
    verifica HTTP, título principal único e ausência de exceções nas rotas
    administrativas, incluindo o cadastro de fechamentos, o prazo sugerido e a
    restrição do anexo digital por tipo de associação. Também verifica o
    histórico e a associação próprios da fixture Leitura, o estado vazio de uma
    conta sem pessoa vinculada e o redirecionamento anônimo; as 22 rotas
    administrativas abertas no navegador são conferidas em 390 px sem overflow
    do documento.
21. O calendário local de fechamentos calcula e ajusta vencimentos por RPC e
    trigger; RLS impede leitura e gravação pela Livraria e não presume feriados.
22. O bloqueio de circulação por associação é separado do estado associativo e
    da exigência configurável de associação ativa; triggers impedem empréstimo,
    renovação e reserva enquanto bloqueada, e o histórico grava cada mudança.
23. A administração RBAC permite criar/editar papéis personalizados, audita as
    mudanças, protege papéis de sistema e bloqueia exclusão enquanto atribuído.
24. A Biblioteca distingue consulta de operação no RBAC. Leitura protege páginas
    e getters; mudanças de catálogo, associações, circulação, inventário,
    aquisições, cadastros e assinaturas exigem a permissão operacional. Perfis
    legados mantêm compatibilidade e negações explícitas prevalecem.
25. Aprovar pedidos de aquisição tem a permissão RBAC própria
    `pode_aprovar_aquisicoes_biblioteca`; a ação e a RPC do banco exigem o
    mesmo privilégio, separado de solicitar/cancelar/receber. Faixas e
    orçamentos não recebem valores padrão: usuários autorizados do Financeiro
    configuram os limites institucionais e a RPC reserva saldo ao aprovar.
26. O leitor pode renovar o próprio empréstimo aberto no portal `/leitor`. A
    RPC resolve a conta vinculada, bloqueia a linha, aplica a política de
    circulação vigente, respeita a associação exigida e o limite de renovações,
    e mantém a auditoria existente. A permissão não permite renovar empréstimo
    de outra pessoa nem consultar diretamente a tabela de circulação.
27. O portal `/leitor/historico` lista devoluções da pessoa autenticada em
    páginas de 20 registros. A consulta usa a identidade vinculada à sessão e
    filtra pessoa e estado no servidor; o leitor não recebe acesso SQL direto à
    tabela de empréstimos. O bootstrap local inclui uma devolução sintética para
    exercitar a tela.
28. O portal `/leitor/associacao` lista e imprime somente as carteirinhas
    vinculadas à pessoa da sessão. A RPC não recebe identificador de pessoa,
    resolve a identidade autenticada no servidor e não concede leitura direta
    das tabelas de associações. O smoke autenticado valida o código permanente,
    oculta uma associação de outra pessoa e confere o layout móvel.
29. O catálogo público agora oferece detalhe por obra com JSON-LD Schema.org
    `Book` e feed RSS 2.0 em `/api/biblioteca/rss`. O detalhe reutiliza a
    consulta pública que filtra obras e catálogo ativos; o feed só recebe os
    campos públicos do catálogo, e a serialização escapa conteúdo para XML e
    contexto JSON dentro de `script`.
30. O OPAC e a página de detalhe exibem capas de rotas `/brand/`, Google Books,
    Open Library e bucket público Supabase. O allowlist rejeita HTTP, origens
    desconhecidas e caminhos locais fora dos assets de marca; a requisição de
    imagem não envia o `Referer` da página.
31. `npm run qa:local:library-suite` coordena testes de RLS, RBAC, circulação,
    associação, concorrência, catálogo e navegador. O executor exige o banco e
    o runtime QA locais, não reseta nem reimporta dados e para no primeiro
    comando que falhar.
32. O perfil Financeiro pode criar lançamentos sem origem, mas não preencher
    manualmente a origem de outro módulo. Vendas e pagamentos ligados continuam
    sendo gravados pelas RPCs transacionais e conciliáveis por uma referência
    única; o teste SQL cobre tentativa de falsificação e escrita legítima.
33. O razão identifica movimentos manuais e de origem integrada, filtra por
    módulo e não oferece edição de origem integrada. As ações também restringem
    update/delete aos movimentos manuais e confirmam que a linha foi alterada.
    O smoke configura uma conta e um centro de custo sintéticos, gera uma venda
    pela RPC real da Livraria, confirma a classificação no razão e restaura a
    configuração anterior ao encerrar.
34. O CSV de bibliografia exporta `capa_url` e o reimporta junto da obra, com
    validação das fontes permitidas pelo OPAC no parser e na RPC. O smoke cobre
    prévia, importação, exportação e rejeição de origem externa desconhecida;
    remove a obra sintética ao encerrar.
35. O smoke verifica as telas de integração da Livraria e da Biblioteca como
    Financeiro. Confirma a conta/centro da venda e grava as classificações de
    multas e aquisições; os cadastros sintéticos e configurações anteriores são
    restaurados no `finally`.
36. O smoke enumera as 48 páginas administrativas da Biblioteca e confirma que
    sessões anônimas são redirecionadas ao login. Também chama os 16 métodos de
    API administrativa com sessão anônima e exige resposta HTTP 403.
37. Páginas de importação bibliográfica e de exemplares exigem permissão de
    operação; o catálogo só mostra atalhos de inclusão/importação/exportação a
    operadores. Os endpoints continuam validando a permissão no servidor.
38. A listagem de associados mantém consulta, mas oculta criação, alteração de
    tipo, bloqueio de circulação, mudança de status e exportação para quem não
    tem `pode_biblioteca_operar`. As páginas de nova associação, tipos e
    renovação aplicam o mesmo gate no servidor.
39. A consulta de pedidos de aquisição permanece disponível sem escrita. Criar
    e alterar pedidos, registrar/selecionar cotações, receber e cancelar exigem
    `pode_biblioteca_operar`; aprovar continua dependendo separadamente de
    `pode_aprovar_aquisicoes_biblioteca`. A página e o teste de RBAC refletem
    essa separação.
40. Listagens de empréstimos e reservas permanecem consultáveis sem operação;
    criação, devolução, renovação, confirmação e cancelamento não aparecem para
    esse perfil. As páginas diretas de novo empréstimo/reserva usam o gate de
    operação e os endpoints de ação continuam verificando RBAC no servidor.
41. Detalhes de obras podem ser lidos sem operação. Edição da obra, mudança de
    estado, criação/exclusão de exemplar e manutenção de assuntos, campos,
    identificadores e marcadores exigem `pode_biblioteca_operar`, inclusive por
    acesso direto às páginas dedicadas.
42. O resumo agregado de visitas é consultável; registrar contagens e corrigir
    valores só aparece com `pode_biblioteca_operar`, cuja validação também é
    repetida pela ação do servidor.
43. Manutenção de autoridades compartilhadas, campos personalizados e situações
    de exemplares mostra controles de escrita apenas a operadores. Relações de
    assunto exigem operação também na entrada direta da rota.
44. Regras gerais/específicas de empréstimo, fechamentos e lembretes podem ser
    consultados pela equipe, mas as configurações ficam desabilitadas e as
    ações de gravação desaparecem sem `pode_biblioteca_operar`.
45. O histórico e a reconciliação de inventário podem ser consultados sem
    escrita. Criar snapshots, ler códigos e encerrar sessões exigem
    `pode_biblioteca_operar`; o acesso segue validado pelas ações do servidor.
46. Relatórios de assinaturas e fascículos são consultáveis; criar/editar
    assinaturas, recalcular previsões, receber/cancelar fascículos e manter
    periodicidades exigem `pode_biblioteca_operar`.
47. Catalogação remota continua consultável, mas registrar fontes SLiMS P2P e
    criar obras são controles de operação. O acervo digital permite leitura e
    download segundo as regras de acesso, enquanto upload, publicação,
    alteração de visibilidade e exclusão só aparecem a operadores.
48. A importação de associados aceita o CSV de Membership do SLiMS e o formato
    GEEF, com prévia, busca de pessoa ativa por e-mail único, tipo local
    opcional, idempotência e trilha de auditoria. A coluna `is_pending=1` é
    preservada como associação suspensa, sem elegibilidade para circulação. O
    fluxo não cria nem atualiza pessoas e não devolve os e-mails consultados na
    resposta.
49. O intercâmbio entre bibliotecas mantém instituições, solicitações e eventos
    em tabelas próprias. A tela permite cadastro, vínculo de exemplar e
    transições; RPCs transacionais validam RBAC, reserva o exemplar ao aprovar e
    o libera no cancelamento pré-envio ou na devolução. O empréstimo local é
    bloqueado enquanto a custódia está aberta. Quando uma cópia é recebida da
    parceira, o sistema cria exemplar local temporário, registra custódia e
    permite circulação local até a devolução; impede reempréstimo ou devolução
    à parceira enquanto houver empréstimo ou reserva pendente.
50. A confirmação de reserva vincula exemplar e titular; o fluxo de retirada
    reaproveita esses vínculos e cria empréstimo. RPC e teste SQL confirmam
    titularidade, reserva `retirado` e exemplar `emprestado` na mesma
    transação. O smoke browser cobre confirmação e retirada pelo fluxo real.
51. O inventário aceita lista TXT/CSV de até 5000 códigos, mantém o leitor
    individual, classifica desconhecidos como extras e ignora duplicatas dentro
    do arquivo. A RPC aplica a permissão de operação e não altera a situação do
    exemplar. QA browser, SQL, Vitest e type-check estão em
    `docs/QA_BIBLIOTECA_INVENTARIO_IMPORTACAO_LISTA_2026-12-23.md`; a cadeia
    integral foi aplicada também no banco Docker QA principal por reset local.
    O snapshot sanitizado foi restaurado; a evidência atualizada está em
    `docs/QA_BIBLIOTECA_SUITE_COMPLETA_2026-12-23.md`.
52. Reporting inclui datasets operacionais de seriados e aquisições em tela,
    CSV, PDF, impressão e definições salvas. Seriados mostra pontualidade por
    fornecedor. Aquisições expõe somente totais por situação e quantidades;
    preços, valores, orçamento, fornecedores e dados pessoais ficam fora da
    RPC. Migrations 180 e 181, testes SQL, Vitest e smoke foram aplicados no
    Docker local; a suíte passou 44/44 comandos com 816 testes em 80 arquivos,
    type-check e 55 grupos autenticados. Commits: `d3b47c6`, `cad8a40`.
53. Papéis RBAC personalizados de uma área só aceitam permissões do mesmo
    módulo; `geef` identifica papéis intencionalmente multimódulo. A tela
    filtra as permissões pelo módulo e preserva papéis antigos cruzados como
    `geef` para revisão; as RPCs validam criação e edição no banco. O teste SQL
    negou vínculos cruzados, aprovou papel multimódulo, preservou papéis de
    sistema e auditoria; type-check passou. Migration
    `20261225060000_rbac_papeis_permissoes_por_modulo.sql`, aplicada somente ao
    Docker local. Quatro testes Vitest e o smoke Playwright autenticado cobrem
    a lógica e a interação do seletor; o smoke verificou os dez grupos GEEF e o
    filtro da Biblioteca sem submeter alterações. Ver
    `docs/QA_BIBLIOTECA_API_RBAC_2026-12-23.md`.
54. As configurações financeiras têm navegação por abas entre Biblioteca e
    Livraria, com estado visível para conta de receita de multas, despesa de
    aquisições e vendas. Usuários autorizados do Financeiro continuam definindo
    os valores nas telas específicas; enquanto faltar conta institucional, a
    tela informa que a integração correspondente permanece bloqueada. O smoke
    autenticado foi ampliado para conferir a aba ativa. Duas fixtures antigas
    que contaminavam contagens do OPAC e do relatório de inventário foram
    isoladas por execução. Com o build standalone local atualizado, a suíte
    passou 45/45 comandos, 823 testes em 82 arquivos, type-check e smokes RBAC,
    Biblioteca, consulta-only e relatórios. Ver
    `docs/QA_CONFIGURACOES_FINANCEIRAS_BIBLIOTECA_2026-12-23.md`.
55. O Financeiro consolida pagamentos de aquisições da Biblioteca por mês e
    forma, mostra quantidade de parcelas/pedidos e a posição atual aprovada e
    em aberto, com filtro por data de pagamento e exportação CSV privada. A rota
    e a fonte de dados repetem a autorização Financeiro; o relatório operacional
    da Biblioteca continua sem valores. Pedidos cancelados saem da posição
    atual, mas os pagamentos históricos permanecem nos totais por data. QA cobre
    datas inválidas, cancelamento e acesso anônimo. Ver
    `docs/QA_BIBLIOTECA_RELATORIO_FINANCEIRO_AQUISICOES_2026-12-23.md`.

## Próximas etapas de implementação

1. O administrador da Biblioteca informa taxa diária e teto em
   `/admin/biblioteca/regras`; o Financeiro define contas e centros de custo em
   `/admin/financeiro/configuracoes/biblioteca` e
   `/admin/financeiro/configuracoes/livraria` quando os valores oficiais forem
   aprovados. As telas já estão prontas para essas decisões.
2. Fazer QA de aceite autenticado dos fluxos financeiros com as contas
   institucionais preenchidas; confirmar atomicidade, idempotência, permissões
   por papel e conciliação dos subledgers com o razão.
3. Aplicar a migration RBAC efetiva em ambiente remoto após autorização
   operacional, revisar usuários e acessos, e só então retirar o fallback das
   flags legadas.

## Gates institucionais ainda pendentes

- **Parametrização financeira:** o sistema já permite configurar taxa diária,
  teto, contas e centros de custo. Os valores e mapeamentos oficiais precisam
  ser definidos pela instituição e pelo Financeiro antes do aceite dos fluxos
  de multa, aquisição e venda; nenhum valor contábil padrão foi presumido.
- **Revisão LGPD de Patrimônio:** a auditoria local encontrou RLS desativado e
  grants amplos em `bens_patrimoniais`, além de actions sem autorização própria.
  A correção envolve responsável, valores e documentos de doação e segue
  bloqueada até identificação explícita de revisor LGPD, como exige
  `skills/lgpd-governanca.md`. O achado e seu alcance local estão registrados
  em `docs/QA_RBAC_PATRIMONIO_2026-12-23.md`.
- **Implantação remota:** a validação e as alterações continuam limitadas ao
  Docker local. Qualquer migration no projeto Supabase remoto requer etapa de
  implantação autorizada e verificação isolada do MCP `supabase-geef`.

## Gates de entrega

- Cada etapa recebe um commit pequeno e revisável antes de avançar.
- Migrations novas são declaradas no manifesto e reproduzidas com
  `npm run db:local:prepare` e `npm run db:local:reset`.
- Testes de segurança usam apenas contas sintéticas locais.
- Não aplicar migrations ao projeto remoto neste fluxo; o gate remoto continua
  apenas leitura até uma etapa explícita de implantação.
- Toda gravação financeira deve ter teste de atomicidade, idempotência e
  permissão positiva/negativa.

56. A tela de regras da Biblioteca organiza parâmetros de circulação, multas, lembretes, regras específicas e fechamentos em abas ARIA com seleção exclusiva de painel e navegação por teclado. Tipos de associação e parametrização financeira abrem suas telas próprias, com controles de acesso independentes. O operador autorizado decide os valores; nenhuma conta ou política institucional é presumida. Os testes de permissões validam a presença das abas e os links para as telas específicas.
57. A suíte integrada inclui `qa:local:library-config-tabs`, que autentica a fixture da Biblioteca, abre cada uma das cinco seções por sua aba, verifica os destinos de tipos de associação e Financeiro e mede overflow no viewport móvel. Na revalidação desta etapa, a unidade e o type-check passaram, mas o teste de navegador parou na autenticação da fixture `fixture-biblioteca@geef.local`; portanto a interação visual não foi confirmada nesta execução. O teste usa somente runtime e banco Docker locais, sem submeter alterações de configuração.
58. O razão oferece filtros apenas para módulos com produtores implementados: Biblioteca e Livraria. Eventos, tarefeiros e institucional permanecem reconhecíveis em rótulos de registros existentes, mas não são anunciados como integrações disponíveis. Cada origem futura requer subledger e fluxo transacional próprios.
