# Matriz de paridade SLiMS 9 Bulian — Biblioteca GEEF

Esta matriz acompanha a adaptação funcional do SLiMS ao GEEF. Ela separa
funcionalidades existentes, paridade parcial e módulos ainda sem implementação;
uma rota ou migration isolada não conta como paridade de um módulo inteiro.

## Referências de escopo

- [Repositório oficial SLiMS 9 Bulian](https://github.com/slims/slims9_bulian) —
  descreve gestão de recursos, circulação, membership e stock taking e organiza
  as áreas administrativas de Bibliography, Circulation, Membership, Stock
  Take, Serial Control, Reporting, Master File e System.
- [Lista de capacidades do SLiMS](https://github.com/slims/slims9_bulian/blob/master/install/Upgrade.inc.php)
  registra também a consulta OPAC por lógica booleana e CQL; essa fonte é
  usada para acompanhar a paridade de busca além da lista de módulos.
- [Stocktake atual](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/current/) —
  registro de exemplares por código e colaboração entre operadores.
- [Histórico de inventários](https://slims.web.id/docs/user-guide/Modules/Stocktake/stocktakehistory/) —
  contagens de existentes, ausentes e emprestados.
- [Relatório do inventário](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/report/),
  [itens não processados](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/lostitems/)
  e [encerramento](https://slims.web.id/docs/user-guide/Modules/Stocktake/initialize/finish/).
- [Data Export](https://slims.web.id/docs/user-guide/Modules/Bibliography/Data%20Export/)
  e [Item Export](https://slims.web.id/docs/user-guide/Modules/Bibliography/Item%20Export/)
  descrevem os arquivos CSV de intercâmbio bibliográfico e de exemplares.
- [OPAC](https://slims.web.id/docs/user-guide/OPAC/aboutopac/) descreve a
  interface pública e a busca simples/avançada do catálogo.
- [Especificação CQL 1.2 (OASIS)](https://docs.oasis-open.org/search-ws/searchRetrieve/v1.0/searchRetrieve-v1.0-part5-cql.html)
  define termos implícitos como `cql.serverChoice = termo` e a avaliação
  booleana da esquerda para a direita.
- [Sobre SLiMS](https://slims.web.id/docs/user-guide/about/) lista o contador
  de visitas da biblioteca entre os recursos do sistema.
- [Exportação de associados SLiMS](https://slims.web.id/docs/user-guide/Modules/Membership/member%20export/)
  descreve a saída CSV dos registros de associados.
- [Cadastro de associados SLiMS](https://slims.web.id/docs/user-guide/Modules/Membership/add%20new%20member/)
  descreve Pending Membership e o bloqueio de circulação correspondente.
- [Sobre o SLiMS](https://slims.web.id/web/pages/about/) lista o provedor
  OAI-PMH em Dublin Core para coleta de metadados; a [especificação OAI-PMH
  2.0](https://www.openarchives.org/OAI/2.0/openarchivesprotocol.htm) define
  seis verbos e os filtros por data/conjunto.
- [Releases oficiais do SLiMS 9 Bulian](https://github.com/slims/slims9_bulian/releases)
  — versão 9.8.0 consultada para comparar busca, exportação PDF, manutenção de
  imagens, reserva round-robin, histórico de empréstimos e segurança.

## Estado no GEEF

| Área SLiMS | Estado GEEF | Implementação e lacunas verificáveis |
|---|---|---|
| Bibliography / OPAC | Parcial | `catalogo_livros`, obras e exemplares compartilhados entre Biblioteca e Livraria; busca simples indexada por trecho e similaridade trigram tolerante a erros de digitação, com busca avançada que combina título, autor, editora, categoria/assunto secundário e equivalente, ISBN/identificador, idioma, série e campos personalizados públicos; lista administrativa com ordenação paginada por título, ISBN, quantidade de exemplares e atualização, além de filtros de visibilidade no OPAC e destaque; catálogo público paginado em blocos de 24 com contagem total e filtros preservados; publicação e destaque na home são configurados separadamente de `ativo`, só operadores RBAC podem alterá-los e obras ocultas não aparecem no detalhe público. OAI-PMH usa paginação PostgreSQL por UUID, contagem total, filtros de datestamp inclusivos e tokens de retomada assinados; P2P preserva o catálogo ativo completo para intercâmbio. Páginas públicas publicam obras visíveis como Schema.org `Book` via JSON-LD, `/api/biblioteca/mods/<id>` fornece ficha bibliográfica MODS XML individual e `/api/biblioteca/rss` fornece feed RSS 2.0 do catálogo público; capas do OPAC são restritas a fontes HTTPS conhecidas ou ao bucket público do Supabase; reserva pelo leitor e empréstimos próprios. Cadastro normalizado de autores e papéis, editoras, assuntos múltiplos e relações, locais de publicação, tipos de material, coleções, localizações, idiomas e séries; campos editoriais de edição, ano, descrição física, classificação e número de chamada; marcadores, campos personalizados tipados, identificadores bibliográficos, etiquetas Code 39 e lombada; intercâmbio bibliográfico CSV, provedor OAI-PMH 2.0 e compatibilidade P2P SLiMS bidirecional. Anexos ficam em bucket privado com publicação individual, URL assinada curta e acesso condicionado; situações emprestado/reservado não são importadas sem vínculos de circulação. Pedidos agrupados por fornecedor incluem cotações, aprovação, recebimento parcial, relatório, incorporação transacional e pagamentos parcelados no razão financeiro sob permissão Financeiro; alçadas configuráveis usam permissões RBAC distintas por limite, e o Financeiro configura empenho por período/centro de custo sem valores padrão; aprovação reserva saldo, pagamento concilia a reserva e cancelamento libera o saldo não pago. Consulta SRU/MARCXML e Z39.50, importação MARCXML/MARC21, exportação MARCXML/ISO 2709 UTF-8 permitem revisão antes de gravar. |
| Circulation | Parcial | Empréstimo, devolução individual e rápida por código único de exemplar, comprovante de empréstimo/devolução imprimível, renovação com regra, limite simultâneo configurável por pessoa na unidade Biblioteca GEEF (0 = sem limite), exceções por tipo de associação/material/coleção com precedência pelo número de critérios, fila FIFO de reservas, permissão e limite de reservas ativas por tipo de associação. As regras são verificadas no banco nos fluxos administrativos e do leitor; uma trava por pessoa protege contra concorrência em obras diferentes. A confirmação automática percorre os códigos de exemplar em rodízio circular por obra, sob lock transacional, e conserva a ordem FIFO das pessoas; a RPC rejeita um exemplar escolhido fora da próxima posição. Reserva confirmada vincula exemplar e titular; a retirada gera empréstimo, encerra a reserva como `retirado` e muda o exemplar para `emprestado` na mesma transação. Histórico/auditoria e multas integradas ao razão. A carência da multa é configurável entre 0 e 365 dias, descontada somente dos dias cobrados; atraso e vencimento continuam sendo calculados sem tolerância. O limite de empréstimos é aplicado no banco em inserções concorrentes; testes PostgreSQL com sessões paralelas confirmam exemplar único, limite por pessoa, posições FIFO e devolução idempotente, com despacho somente à primeira reserva. O calendário configurável de fechamentos ajusta o vencimento sugerido e os prazos gravados, sem presumir fins de semana. Multas aceitam pagamentos integrais ou parciais idempotentes, cada parcela conciliada no razão com trilha de operador/data/forma; o saldo e os recebimentos são informados separadamente. A carteirinha Code 39 localiza a pessoa nos formulários de empréstimo e reserva; o RPC mantém as validações ao registrar o empréstimo. O fluxo interbibliotecas registra custódia de cópias GEEF e incorpora cópias recebidas da parceira à circulação local até a devolução, sem misturá-las ao inventário patrimonial ou permitir reempréstimo a outra instituição. Não há reserva de sala. |
| Membership | Parcial | Associação própria da Biblioteca ligada a pessoas GEEF, eventos auditáveis de criação/alteração com snapshots de estado/vigência, código de carteirinha permanente com Code 39 imprimível e vigência padrão configurável em dias por tipo. Exportação CSV da lista filtrada sob permissão de operação, em lotes de até mil e até 100 mil linhas; exclui e-mail, documento e observações. Importação CSV compatível com cabeçalhos de associados do SLiMS e do GEEF, com prévia, associação opcional a tipo local, busca por e-mail único de pessoa GEEF ativa, sem criar ou alterar cadastros pessoais; `is_pending=1` do SLiMS é preservado como associação suspensa, sem elegibilidade para circulação. Ignora linhas inválidas, ambíguas, sem correspondência ou conflitantes e é idempotente para vigências e estados iguais. Fim manual prevalece; a regra só se aplica a novas associações/renovações e estados anteriores não são recalculados. No primeiro dia após o fim inclusivo, o dispatcher encerra automaticamente o estado ativo e grava a transição no histórico; o processamento é idempotente. Elegibilidade é configurável na unidade atual Biblioteca GEEF. O bloqueio de circulação é independente do estado e da vigência associativa: empréstimos, renovações e reservas (inclusive confirmação) são barrados pelo banco até a liberação, com trilha auditável. Eventos antigos não são reconstruídos; a situação anterior ao marco de auditoria fica indisponível no cruzamento. Associação não pode ser apagada. Renovação manual cria nova vigência e encerra a anterior atomicamente. Não há mensalidade. |
| Stock Take | Implementado (base operacional) | Sessões com snapshot completo ou filtrado por localização, qualquer assunto vinculado à obra e situação do exemplar, escopo preservado, leitura individual ou importação de até 5000 códigos por arquivo TXT/CSV, registro idempotente de conhecidos e extras, contagem de repetidos, operadores concorrentes via RPC, relatório/CSV de reconciliação e histórico com filtros e paginação; encerramento não exclui exemplares. |
| Serial Control | Implementado (base operacional) | Assinaturas com edição controlada e auditada, periodicidades mantidas no Master File (dias, semanas, meses e anos), previsões idempotentes, recebimento transacional com operador/data e exemplar no acervo, encerramento/cancelamento justificados e relatórios por assinatura/fornecedor de volumes, atrasos, taxa de recebimento e atraso médio/mediano. O histórico de fascículos usa paginação real de 50 itens e contagem exata, sem truncar silenciosamente após 500; filtros por situação, atraso e assinatura são aplicados no PostgreSQL antes da paginação. |
| Reporting | Parcial | Contadores, três proporções fixas e até cinco fórmulas pessoais em DSL aritmética; agregação por assunto, tipo, coleção, idioma, série, classificação bibliográfica, localização ou situação; série mensal de retiradas/devoluções; cruzamento com snapshots de associação; resumo financeiro de multas e recebimentos no razão; contagem diária agregada de associados e visitantes. Os relatórios de empréstimos mantêm resumo de 200 linhas e consulta completa paginada em blocos de 25, busca por pessoa/e-mail/título/código, filtros de retirada/localização/assunto e CSV integral até 100 mil linhas, com controle de acesso da Biblioteca. Definições pessoais de filtros e datasets, impressão/PDF e CSV geral permanecem disponíveis. |
| Master File | Parcial | Autores múltiplos, editoras, assuntos, locais de publicação, localizações, tipos de material, coleções, idiomas, séries, marcadores, campos personalizados, identificadores bibliográficos e situações de exemplares têm entidades normalizadas e manutenção administrativa. Assuntos podem se relacionar por hierarquia de termo mais amplo, termo relacionado, ver também e termo equivalente; referências cruzadas são bidirecionais e ciclos hierárquicos são bloqueados. A busca OPAC considera termos equivalentes vinculados aos assuntos atribuídos. Cada obra pode ter até 50 assuntos, com um assunto principal preservado para compatibilidade; o OPAC exibe e pesquisa os assuntos secundários. Situações configuráveis incluem código, nome, bloqueio de empréstimo e exclusão do inventário; estados emprestado/reservado são controlados pela circulação. Formulários de empréstimo, importação, OPAC e inventário consultam as regras ativas. Marcadores aceitam nome e URL HTTP(S) opcional e vinculam-se a várias obras. Campos editoriais armazenam edição, ano de publicação e descrição física; campos próprios aceitam texto, número, data, URL, lista de opções e sim/não; valores públicos podem ser buscados quando o campo ativo permite exibição pública. Etiquetas Code 39 imprimíveis estão disponíveis. Padrões administrativos configuráveis geram de 1 a 500 exemplares por lote, com prefixo, sufixo e largura numérica; a transação serializa padrões concorrentes, pula códigos já utilizados e avança o contador junto com a criação. Cadastro manual e importação CSV continuam disponíveis. |
| System | Parcial | Hub administrativo da Biblioteca com regras ativas e atalhos para operação, catálogo, inventário, relatórios e visitas; busca catalográfica indexada automaticamente. O contador guarda somente quantidade por dia e categoria, identifica o operador, exige justificativa em ajustes negativos e usa chave de idempotência para evitar duplicação por repetição do envio; não armazena dados pessoais dos visitantes. Associações vencidas são encerradas pelo dispatcher agendado com evento auditável. Lembretes idempotentes de vencimento/atraso e fim de associação são configuráveis pela Biblioteca, enfileirados pelo dispatcher agendado e enviados somente a pessoas com e-mail válido e autorização ativa. Para desenvolvimento, o PostgreSQL local tem backup com verificação SHA-256 e ensaio de restauração descartável; backup/recuperação de produção continuam no Supabase e faltam controles próprios para políticas institucionais ainda não definidas. |

## Comparação com SLiMS 9.8.0

| Capacidade upstream | Estado e adaptação no GEEF |
|---|---|
| Busca Fuzzy e Sphinx | Busca aproximada por trigram e índice PostgreSQL já cobre a tolerância a erros sem manter um segundo índice externo. Não há seletor Sphinx; há benchmark local repetível com 20 mil obras sintéticas e mediana/p95 (`docs/QA_BIBLIOTECA_BUSCA_ESCALA.md`), mas escala e latência do acervo real ainda precisam de medição com volume representativo. |
| Busca booleana e CQL | Adaptada no catálogo público com índices `anywhere`, `title`, `author`, `publisher`, `subject`, `isbn`, `language`, `series`, `edition`, `publication_year`, `classification`, `publication_place` e `resource_type`, aliases bibliográficos, termo sem índice via `cql.serverChoice`, relações `=`, `==`, `=/string`, `any`, `all`, `all/windowSize`, `adj` e `exact`, booleanos `AND`, `OR`, `NOT`, `prox` e parênteses com avaliação à esquerda. `adj` compara uma sequência de palavras consecutivas e ordenadas dentro de um valor do índice; `all/windowSize` localiza todas as palavras numa janela limitada. `prox` compara posições de tokens dentro de um valor do mesmo índice, com unidade `word`, distância limitada e ordenação opcional; campos compostos e unidades adicionais seguem fora. `exact` compara o campo integral sem diferenciar caixa; `sortBy` ordena globalmente até três índices entre título, autor, editora, idioma e série antes da paginação. O parser e a RPC validam AST, operadores, distância, campos e ordenação; a RPC PostgreSQL só é executável por `service_role` e filtra visibilidade OPAC. Limites e QA estão em `docs/QA_BIBLIOTECA_OPAC_CQL_2026-12-23.md`; modificadores adicionais de relação, context sets arbitrários e índices sem equivalente no catálogo permanecem fora. Atribuições para os context sets Dublin Core, Bath e subset Bibliographic da Library of Congress são normalizadas para campos allowlisted do GEEF, incluindo `bib.edition`, `bib.dateIssued`, `bib.classification`, `bib.originPlace` e `dc.type`. |
| Exportação de relatórios em PDF | Adaptada com arquivo PDF paginado gerado no servidor, usando as mesmas datas, localização, assunto, datasets, métricas, fórmulas e agregação do CSV; exportação exige permissão de consulta da Biblioteca, usa `private, no-store` e limita a 10 mil linhas e 25 MB. Testes de conteúdo e autorização estão em `tests/biblioteca-report-pdf-route.test.ts` e no smoke autenticado local. |
| Image Maintenance Tool (cleanup, rebuild, backup e sync) | A tela de integridade do acervo digital lista referências sem objeto, objetos órfãos e divergências disponíveis de tamanho/MIME em paginação, sob permissão da Biblioteca, sem expor downloads. Operadores podem sincronizar tamanho e MIME do cadastro com os metadados allowlisted do objeto; cada mudança fica em histórico paginado e idempotente. A lista de anexos verifica SHA-256 e tamanho no próprio servidor, limitado a 50 MB, e sinaliza conteúdo divergente sem revelar bytes. Operadores podem restaurar uma cópia original somente quando seu formato e SHA-256 correspondem ao cadastro; a gravação usa caminho novo, comparação concorrente e auditoria, mantendo o objeto anterior para revisão. A remoção de órfão é individual, confirmada pelo operador, revalidada no banco e registrada antes de remover e verificar o Storage. Capas usam `/brand`, fontes externas allowlisted e Storage do Supabase; cartões e detalhes públicos usam derivações sob demanda de `next/image`, armazenadas no cache do Next sem pasta manual de miniaturas. O PostgreSQL local tem dump com manifesto SHA-256 e restauração ensaiada em banco Docker descartável (`docs/LOCAL_GEEF_DATABASE.md`); retenção e recuperação de produção seguem pendentes, dependentes da política Supabase institucional. |
| Reserva round-robin | Adaptado: a confirmação seleciona o próximo código disponível em ordem circular por obra e grava o último exemplar atribuído; uma trava na obra serializa confirmações concorrentes. O fluxo administrativo mantém FIFO entre pessoas e rejeita a seleção de uma cópia fora do rodízio. O teste de banco em `tests/sql/biblioteca-reserva-rodizio.sql` cobre início, avanço, wrap-around e tentativa de desvio manual. |
| Manutenção do histórico de empréstimos | O GEEF guarda eventos com ator e horário e protege a transição no banco. No detalhe, operadores podem abrir divergências classificadas e encerrá-las com justificativa; a trilha append-only registra abertura e resolução. O empréstimo e os movimentos financeiros não são editados por esse fluxo. Uma correção de estado operacional continua exigindo uma nova ação apropriada, e diferenças em multa/pagamento seguem para o Financeiro. |
| Configuração de temas OPAC e uploads para repositórios externos | O OPAC usa a identidade visual pública do GEEF, sem seletor de temas. O intercâmbio adaptado usa OAI-PMH, SRU/Z39.50 e P2P; compatibilidade de upload com repositórios adicionais não foi validada. |
| Segurança de uploads, scraping, anexos, visitor counter e saída | Há allowlists, armazenamento privado, URL assinada e testes de autorização/RLS locais. No bucket digital, leitura direta está restrita à operação da Biblioteca; perfis de consulta e associados dependem da rota que aplica publicação, tipo e vigência. Upload, publicação, exclusão, importação bibliográfica e importação de exemplares exigem `pode_biblioteca_operar`; exportação CSV e acesso a dados internos também. Exclusões de anexos agora registram operador, caminho, SHA-256, tamanho e estados de remoção do objeto e do cadastro. Prévia de MARC, exportação MARC e desempenho de periódicos usam `pode_biblioteca_consultar`. A emissão de URLs assinadas tem cota transacional de 20 por cliente/minuto em PostgreSQL, compartilhada entre réplicas, armazena apenas SHA-256 da chave anônima, remove chaves inativas após 24 horas e falha fechada se o serviço estiver indisponível; teste concorrente local cobre 32 chamadas simultâneas. As exportações CSV administrativas escapam células, neutralizam fórmulas após espaços Unicode ou controles iniciais, limitam-se a 100 mil linhas de dados e 25 MB, usam `no-store` e `nosniff`; a suíte cobre vetores de fórmula, bytes e limites. APIs e Server Actions de autores, versões, músicas e sessões exigem `pode_publicar`, como as respectivas telas administrativas; o upload de passes também bloqueia usuários anônimos. Os testes cobrem chamadas diretas, validação e gravação autorizada em `docs/QA_APIS_MUSICA_RBAC_2026-12-23.md`. O endpoint OAI-PMH aceita somente formulário URL-encoded, limita corpos POST e URLs a 8 KiB, evita consultas para verbos que não precisam do catálogo, resolve `GetRecord` pelo UUID validado, limita a carga de listas a 10 mil obras e cada resposta a 5 MB. O RSS consulta até 50 obras públicas mais recentes, limita títulos, descrições e assuntos e recusa saídas acima de 2 MB. O P2P limita URLs a 8 KiB, textos a 500 caracteres, assuntos a 20 por obra e saídas a 2 MB; busca e detalhe usam páginas de até 20 registros e alias decimal indexado, sem varrer o catálogo para resolver detalhes. O contador permanece agregado, autenticado e sem identificação individual, limita operadores a 60 lançamentos por hora e aceita reenvios idempotentes sem consumir novos lançamentos. A revisão dos demais endpoints públicos e saídas administrativas ainda está em andamento; a migration do limitador distribuído não foi aplicada ao Supabase remoto. |

## Ordem de implementação

Nas rotas públicas de música, slugs e listas só expõem status ativo; APIs de
sessão deixam de retornar letra de músicas não ativas ou sessões encerradas, e
observações internas são omitidas das saídas públicas. A cobertura está em
[`QA_MUSICAS_PUBLICAS_2026-12-23.md`](QA_MUSICAS_PUBLICAS_2026-12-23.md).

As origens do RSS e do OAI-PMH vêm da URL institucional HTTPS configurada, sem
usar `Host`/`x-forwarded-host` recebidos para construir identificadores e links.
Produção sem essa configuração responde 503; o ambiente local usa origem fixa.
Evidência e cobertura estão em `docs/QA_BIBLIOTECA_ENDPOINTS_PUBLICOS_2026-12-23.md`.

O catálogo público também permite ordenar resultados por título A–Z ou Z–A.
Na direção inversa, a paginação percorre os blocos estáveis em ordem reversa,
sem carregar o acervo inteiro para ordenar em memória. O filtro por
disponibilidade considera estados ativos liberados para empréstimo e atualiza
total e paginação no PostgreSQL sem expor linhas de exemplares. Testes de banco
e navegador estão em `tests/sql/biblioteca-opac-disponibilidade.sql` e
`docs/QA_BIBLIOTECA_OPAC_DISPONIBILIDADE_2026-12-22.md`; a operação está
descrita em `docs/BIBLIOTECA_SISTEMA.md`.

A visibilidade pública e o destaque na home usam campos próprios do registro
bibliográfico. O filtro público é aplicado antes da paginação e do total, e a
edição exige `pode_biblioteca_operar` também no RPC. Consulte
[`QA_BIBLIOTECA_OPAC_VISIBILIDADE_DESTAQUE_2026-12-22.md`](QA_BIBLIOTECA_OPAC_VISIBILIDADE_DESTAQUE_2026-12-22.md)
para o teste de permissão e roteiro visual.

1. Bibliography: pedidos agrupados por fornecedor cobrem rascunho, solicitação,
   comparação de cotações por item e frete, validade, seleção de proposta,
   mínimo configurável de fornecedores cotados, aprovação, recebimento parcial
   e criação rastreável dos exemplares. Pagamentos por parcelas conciliam no
   razão pelo módulo Financeiro; alçadas por valor são configuradas com
   permissões RBAC por faixa. O Financeiro configura orçamentos por período e
   centro de custo sem valores padrão; a aprovação compromete saldo e o
   cancelamento libera a parte não paga. Sessões PostgreSQL concorrentes
   confirmam que aprovações simultâneas não excedem o limite configurado.
2. Membership: tipo já define vigência padrão e a unidade Biblioteca GEEF
   configura se exige associação ativa. Confirmar eventual cobrança antes de
   integrá-la ao Financeiro; mensalidade não está presumida.
3. System: definir políticas institucionais restantes e revisar a orientação de
   backup/recuperação conforme o ambiente Supabase contratado.
4. Circulation: rodízio circular de exemplares ao confirmar reservas está
   implementado e coberto por testes SQL e de duas sessões concorrentes. Veja
   `docs/BIBLIOTECA_CIRCULACAO.md`.
5. System: inventário paginado de referências ausentes e objetos órfãos no
   Storage, reparo manual de metadados, restauração de cópia original validada e
   remoção individual de órfão estão implementados com trilha paginada. Capas
   públicas usam derivações sob demanda do Next Image; a integração de backup e
   recuperação de produção continua dependente do ambiente institucional.

## Evidências e limites

- A auditoria das exportações administrativas da Biblioteca está registrada em
  [`QA_EXPORTACOES_ADMIN_2026-12-23.md`](QA_EXPORTACOES_ADMIN_2026-12-23.md).
  A autorização e os limites técnicos têm cobertura local; o padrão atual de
  datasets inclui empréstimos, associação e valores financeiros sem filtro, e
  a revisão institucional para definir a exposição mínima segue pendente.
- A revisão da observabilidade e da retenção de eventos está em
  [`QA_PRIVACIDADE_OBSERVABILIDADE_2026-12-23.md`](QA_PRIVACIDADE_OBSERVABILIDADE_2026-12-23.md);
  o expurgo de 180 dias existe como função SQL, mas não há agendamento no
  checkout.
- O inventário tem migration, RPCs com permissão da Biblioteca, teste SQL de
  RLS e documentação em `docs/BIBLIOTECA_INVENTARIO_ACERVO.md`.
- O catálogo normalizado e a manutenção administrativa estão documentados em
  `docs/BIBLIOTECA_CATALOGO_AUTORIDADES.md`; etiquetas em
  `docs/BIBLIOTECA_ETIQUETAS.md` e relatórios em
  `docs/BIBLIOTECA_RELATORIOS.md`; busca, backup e recuperação em
  `docs/BIBLIOTECA_SISTEMA.md`.
- O fluxo de pedidos, as transições, o recebimento e as fronteiras com o
  Financeiro estão em `docs/BIBLIOTECA_AQUISICOES.md`.
- A classificação de despesas, pagamentos por parcelas e conciliação no razão
  estão em `docs/BIBLIOTECA_FINANCEIRO_AQUISICOES.md`.
- O provedor de coleta Dublin Core, a paginação, os datestamps e os limites de
  publicação estão em `docs/BIBLIOTECA_OAI_PMH.md`.
- A pesquisa SRU/MARCXML, os campos usados e a revisão antes de salvar estão
  em `docs/BIBLIOTECA_CATALOGACAO_REMOTA_SRU.md`.
- O protocolo P2P MODS e os limites dos dados públicos estão em
  `docs/BIBLIOTECA_P2P.md`; fichas individuais MODS XML do OPAC estão em
  `docs/BIBLIOTECA_MODS_XML.md`.
- A manutenção de autoridades e a hierarquia de assuntos estão em
  `docs/BIBLIOTECA_CATALOGO_AUTORIDADES.md`.
- Anexos digitais podem ser internos, públicos ou publicados para tipos
  determinados de associados da Biblioteca. A leitura por associado exige conta
  vinculada, tipo correspondente e vigência ativa; a política é aplicada pelo
  RLS e confirmada novamente antes de emitir a URL assinada. O teste SQL cobre
  acesso anônimo, tipo permitido/incompatível, expiração e isolamento da tabela
  de vínculos. Detalhes em `docs/BIBLIOTECA_ACERVO_DIGITAL.md` e
  `docs/TUTORIAL_QA_BIBLIOTECA.md`.
- Implementações locais e testes não provam migração aplicada, RLS hospedada,
  impressão física, nem regras institucionais ainda não decididas.

Cada etapa exige migration local, teste de segurança por perfil, fluxo browser
com fixture, documentação e commit próprio. Nenhuma migration é aplicada ao
projeto remoto neste fluxo.
