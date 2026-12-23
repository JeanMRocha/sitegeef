# QA local — suíte integrada da Biblioteca

**Data:** 23/12/2026
**Ambiente:** Docker Supabase `geef-biblioteca-local`, fixtures locais e Next QA em `http://localhost:3501`
**Resultado:** 41/41 comandos aprovados

## Cobertura executada

`npm run dev:local:qa` iniciou o servidor autenticado e
`npm run qa:local:library-suite` executou a suíte sem resetar ou importar o
banco e sem acessar o Supabase remoto. Os blocos cobriram:

- RLS/RBAC, leitura do associado, importação/exportação e separação Biblioteca,
  Livraria e P2P;
- empréstimo/devolução, associações, renovação, calendário e políticas de
  circulação/reserva;
- limites concorrentes de empréstimo, orçamento, reserva, rodízio de cópias e
  sequência de códigos de exemplares;
- integridade/reparo do acervo digital, lembretes, expiração e paginação do OPAC;
- reconciliação de empréstimos, alçadas/orçamentos de aquisição, remoção auditada
  de órfãos/anexos e consulta booleana CQL;
- 524 testes automatizados e type-check;
- smoke autenticado com 51 grupos, incluindo PDF privado, importação/exportação,
  orçamento, razão financeiro e fluxos de associado;
- 51 páginas administrativas redirecionadas para login e 21 handlers de API
  administrativos negados com HTTP 403 para sessão anônima;
- perfil Biblioteca consulta-only e relatório com 205 registros, exportação,
  filtro de atraso e layout móvel.

## Correção encontrada

Os seis scripts de concorrência/volume chamavam
`node_modules/supabase/bin/supabase.exe`, caminho inexistente na versão do
pacote instalada. A chamada passou a usar o shim oficial
`node_modules/supabase/dist/supabase.js` via `process.execPath`, centralizado em
`scripts/supabase-local-database-url.mjs`. O helper mantém a checagem de que a
URL do banco aponta para localhost e não imprime as variáveis de ambiente
retornadas pelo CLI.

## Limites da evidência

Os smokes cobrem as rotas listadas pelo script de QA local, não todas as rotas
HTTP do repositório. A auditoria global de handlers e saídas permanece em
andamento. A execução prova somente o ambiente Docker local, não o Supabase
remoto nem a homelab.

Veja também [a skill de uso do CLI Supabase local no Node](../skills/supabase-local-cli-node.md)
e o [roteiro operacional](../operations/testing/TESTING_GUIDE.md).
## Revalidação de 23/12 após suporte CQL ampliado

Esta execução posterior ampliou o conjunto Vitest para 78 arquivos e 792 testes.
Os passos 1–38 da suíte agregada passaram, incluindo RLS/RBAC, SQL de políticas,
concorrência, OPAC/CQL, Vitest e TypeScript. O smoke de interface passou duas
vezes isoladamente com 51 grupos, 51 rotas administrativas protegidas e 21 APIs
negadas para anônimos; o smoke consulta-only e o relatório de volume também
passaram isoladamente.

A reexecução agregada não concluiu 41/41: o Next.js em desenvolvimento retornou
uma vez `TypeError: frame.join is not a function` e, em outra tentativa, HTTP 500
transitório na rota de importação de associados. Após reiniciar somente o runtime
QA da porta 3501, a rota respondeu HTTP 200 e o smoke completo passou. Isso não
prova uma execução integrada verde após a última alteração de runtime; o passo
pendente é estabilizar o servidor de desenvolvimento para a suíte longa ou
executar o mesmo smoke em runtime de produção local.

Nenhuma fixture permanente foi criada pelos fluxos de navegador; as fixtures
sintéticas foram removidas no encerramento dos smokes. O servidor público da
porta 3500 e o Supabase remoto não foram alterados.

## Revalidação integrada em standalone local

Após ajustar o launcher QA para compilar e servir o standalone local, a suíte
integrada concluiu 41/41 comandos em 23/12. A execução incluiu build de
produção local, 792 testes em 78 arquivos, type-check, smoke completo com 51
grupos, RBAC consulta-only e os relatórios de volume com 205 registros. O
smoke confirmou 51 páginas administrativas redirecionando usuários anônimos
para login e 21 handlers administrativos retornando HTTP 403.

O launcher copia também os dados e fontes usados dinamicamente pelo PDFKit para
o standalone. O fluxo de visibilidade do OPAC agora espera a resposta real da
ação autenticada antes de validar a home atualizada, evitando uma espera de
navegação que não representa o término da Server Action nesse runtime.

A página pública em `localhost:3500` foi verificada separadamente: home HTTP
200 e CSS global HTTP 200 (289871 bytes), com estilos computados carregados no
navegador. Essa evidência cobre apenas o runtime local e o banco Docker de QA;
não valida Supabase remoto, homelab ou produção.

## Inventário por lista de códigos

A migration `20261225020000_biblioteca_inventario_importar_lista_codigos.sql`
adiciona RPC autenticada para listas TXT/CSV no inventário. Em 23/12, o teste
SQL local confirmou leitura de conhecidos, extras únicos e negação para
Livraria; o smoke browser validou upload de CSV com cabeçalho, resumo e remoção
da fixture. Após validação do cabeçalho e aspas, a suíte Vitest passou com 80
arquivos e 803 testes, e o type-check passou.

O banco Docker existente possui divergência no histórico CLI: `migration up`
parou ao tentar recriar `biblioteca_limite_urls_assinadas`. A nova migration
foi aplicada com `psql` somente no Docker local; não houve reset ou aplicação
remota. Uma instância Docker temporária e isolada aplicou as 178 migrations em
sequência limpa e confirmou a RPC e o RLS da tabela de inventário. O ledger
divergente do banco QA principal continua sem reset. O detalhe está em
[`QA_BIBLIOTECA_INVENTARIO_IMPORTACAO_LISTA_2026-12-23.md`](QA_BIBLIOTECA_INVENTARIO_IMPORTACAO_LISTA_2026-12-23.md).

## Reconstrução QA e estado público local (23/12)

A pendência do ledger descrita acima foi resolvida no banco Docker de QA. Foi
feito backup local validado e restore-check em banco descartável antes do
`npm run db:local:reset`. O reset aplicou as 178 migrations e terminou na versão
`20261220000257`; a RPC `biblioteca_inventario_registrar_lista_codigos(uuid,text[])`
foi encontrada. Em seguida, `npm run db:local:import` restaurou 21 tabelas,
349 registros e 10 contas QA. Nenhuma operação atingiu o Supabase remoto.

Após a reconstrução, `npm run qa:local:library-suite` passou os 41 comandos:
803 testes em 80 arquivos, type-check, smoke autenticado com 52 grupos, RBAC
consulta-only e relatórios de volume. Foram confirmadas 51 páginas administrativas
redirecionando sessão anônima ao login e 21 handlers administrativos retornando
403. Os smoke tests removeram suas fixtures temporárias.

A página pública da porta 3500 foi reaberta em Chromium headless após essa
execução: documento HTTP 200, CSS global HTTP 200 com 289871 bytes, família
Manrope computada, navegação e cards públicos renderizados. A imagem de uma
sessão anterior mostra HTML sem estilos, mas esse estado não foi reproduzido no
runtime atual. Se aparecer novamente no navegador, recarregar ignorando o cache
(Ctrl+Shift+R) e conferir no DevTools se a requisição `/_next/static/css/app/layout.css`
retorna 200. Esta verificação cobre somente o runtime local.

## Build isolado por porta e suíte completa (23/12)

Para executar o standalone QA sem concorrer com o build da porta 3501, o
launcher usa `.next-local-qa-<porta>` por padrão em portas diferentes de 3501.
`GEEF_LOCAL_QA_BUILD_DIR` permite selecionar uma pasta de prefixo validado; o
Next, o copiador de assets e o servidor standalone usam o mesmo caminho.

A execução em `http://127.0.0.1:3503` concluiu
`npm run qa:local:library-suite` com **42/42 comandos aprovados**. Incluiu 179
migrations no banco local, 807 testes em 80 arquivos, type-check, smoke
autenticado com 53 grupos, 51 páginas administrativas redirecionando para
login e 21 APIs anônimas negadas com 403. Também passaram o perfil
consulta-only e relatórios com 205 registros, exportação CSV, filtro de atraso
e verificação móvel em 390px. O smoke criou e removeu a sessão sintética de
inventário para verificar os totais CSV/PDF.

Essa evidência cobre Docker e runtimes locais. Não prova implantação remota,
homelab ou produção.

## Reporting de seriados e revalidação final (23/12)

O dataset **Assinaturas e fascículos** foi adicionado a tela, CSV, PDF,
impressão e filtros de definições salvas. A nova migration local aceita o
identificador `seriados` no constraint de filtros e foi aplicada como a 180ª
migration do banco Docker. O relatório reutiliza a RPC já protegida do Serial
Control e mantém apenas métricas operacionais por fornecedor; não exporta
custos ou dados pessoais.

A suíte foi reexecutada no standalone local da porta 3505: **43/43 comandos**,
**812 testes em 80 arquivos**, type-check, smoke com **54 grupos**, 51 páginas
administrativas protegidas e 21 APIs anônimas negadas com HTTP 403. Passaram
também RBAC consulta-only e relatórios de volume com 205 registros. A tela de
seriados e suas exportações CSV/PDF foram verificadas por sessão autenticada.

## Aquisições operacionais e revalidação (23/12)

Relatórios agora incluem pedidos agrupados por situação, linhas e quantidades
solicitadas/recebidas. A RPC protegida não retorna fornecedor, preços, valores,
orçamento ou dados pessoais; parâmetros financeiros oficiais continuam sem
presunções. A migration e o teste SQL foram aplicados ao Docker local como a
181ª migration.

A suíte local fechou **44/44 comandos** no standalone da porta 3506, com **816
testes em 80 arquivos**, type-check, smoke autenticado com **55 grupos**, 51
páginas administrativas protegidas, 21 APIs negadas para anônimos, consulta-only
e relatório de volume. O smoke validou tela, CSV e PDF do conjunto operacional
de aquisições. Não houve alterações remotas.

## Revalidação da vigência de associações por tipo (23/12)

`npm run db:local:test-association-expiry` foi executado novamente no Docker
local saudável. O teste confirmou o último dia inclusivo da vigência, preservação
de associações suspensas e encerradas manualmente, execução restrita ao papel
`service_role`, encerramento idempotente com evento auditável e aplicação do
prazo padrão do tipo ao renovar. O teste terminou com `ROLLBACK`; não deixou
fixtures no banco. Nenhum dado ou migration foi enviado ao Supabase remoto.

## Relatório financeiro de aquisições e revalidação final (23/12)

O módulo Financeiro agora consolida parcelas de aquisições da Biblioteca por
mês e forma de pagamento, filtra por data efetiva, expõe a posição atual dos
pedidos não cancelados e exporta CSV `private, no-store`. Parcelas históricas de
pedidos cancelados permanecem nos totais pagos, mas não aumentam o saldo em
aberto. O acesso anônimo à exportação retorna HTTP 403 e datas inválidas retornam
HTTP 400. O relatório operacional da Biblioteca continua sem valores de
pagamento.

O teste unitário cobre precisão em centavos, agrupamento, filtros inclusivos e
pedidos cancelados. A suíte completa foi executada no standalone local da porta
3507 com **45/45 comandos**, **823 testes em 82 arquivos**, type-check, RBAC,
smoke autenticado da Biblioteca com **56 grupos**, consulta-only e relatório de
volume. Não houve gravação no Supabase remoto.


## Revalidação das abas de configuração (23/12)

A tela /admin/biblioteca/regras e os links às configurações específicas foram incluídos no smoke autenticado de 56 grupos. O primeiro smoke sobre servidor QA antigo foi interrompido por HTTP 404; com build standalone isolado e atualizado na porta 3507, o fluxo foi validado. O teste de período inválido agora localiza o alerta pelo texto da mensagem para não contar alertas globais da aplicação; confirmou resposta 200, mensagem apresentada e exportação CSV oculta.

A suíte agregada no mesmo standalone concluiu 46/46 comandos, 823 testes em 82 arquivos, type-check, RBAC, o smoke autenticado de 56 grupos, consulta-only e relatório de volume. A etapa `qa:local:library-config-tabs` percorreu as cinco abas e conferiu os destinos específicos em viewport móvel de 390 px, sem submeter alterações. Os testes usam o Supabase PostgreSQL em Docker local; nenhum reset/import foi executado nesta rodada e nenhum ambiente remoto foi acessado.

## Revalidação após limitar origens financeiras disponíveis (23/12)

Depois que o razão deixou de anunciar Eventos, Tarefeiros e Institucional como
integrações disponíveis sem produtores transacionais, o smoke ainda esperava
esses filtros antigos e interrompia a suíte. A asserção foi atualizada para
exigir `manual`, `biblioteca` e `livraria` e rejeitar origens sem produtor.
Também foi usada uma instância standalone isolada e atualizada na porta 3512;
o servidor antigo da porta 3501 permaneceu intacto.

A repetição concluiu os **46/46 comandos**, incluindo **823 testes em 82
arquivos**, type-check, abas de configuração, smoke autenticado com 56 grupos,
consulta-only e relatório com 205 registros. Nenhuma migration foi aplicada e
nenhum serviço Supabase remoto foi acessado.

## Acesso às configurações financeiras por papel (23/12)

O smoke de abas também percorre as configurações financeiras autenticado como
`fixture-financeiro`: confirma as abas Biblioteca e Livraria, os formulários
específicos de multas e aquisições da Biblioteca, a navegação até o mapeamento
da Livraria e o layout em 390 px. A fixture `fixture-biblioteca` recebe a tela
de acesso restrito ao abrir a configuração Financeira. Nenhum formulário é
enviado.

A suíte local concluiu novamente **46/46 comandos**, com **823 testes em 82
arquivos**, type-check, smoke autenticado de 56 grupos, consulta-only e
relatório com 205 registros. Essa verificação cobre Docker local, sem alterações
no Supabase remoto.

## Abas internas da integração financeira da Biblioteca (23/12)

A tela Financeiro da Biblioteca agora tem navegação própria entre **Multas** e
**Aquisições**, além das abas principais Biblioteca/Livraria. O smoke abre cada
seção por sua aba, valida as seções-alvo e mantém os testes de acesso por papel:
Biblioteca recebe acesso restrito ao Financeiro; Financeiro pode abrir as
configurações específicas sem submeter os formulários. O layout financeiro foi
conferido em viewport de 390 px.

A execução integrada no runtime local standalone concluiu **46/46 comandos**,
**823 testes em 82 arquivos**, type-check, smoke autenticado de 56 grupos,
consulta-only e relatório com 205 registros. O Supabase remoto não foi acessado.

## Revalidação integrada das configurações e permissões (23/12)

Após acrescentar cobertura positiva às gravações de multas e aquisições, a
suíte completa foi executada em uma instância standalone isolada na porta 3517.
Concluiu **46/46 comandos**, **825 testes em 82 arquivos**, type-check, smoke
autenticado de 56 grupos, consulta-only e relatório volumétrico com 205 linhas.
As abas de Biblioteca e Financeiro foram verificadas com seus papéis locais,
incluindo negação de acesso e layout móvel. O banco Docker local não foi
resetado; nenhum dado de configuração foi submetido e o Supabase remoto não foi
acessado.

## Revalidação após ordenação CQL por idioma e série (23/12)

Depois de incluir idioma e série no `sortBy` de CQL e aplicar sua migration
somente no ambiente local, a suíte foi repetida contra uma instância
standalone isolada na porta 3517. Concluiu **46/46 comandos**, **828 testes em
82 arquivos**, type-check, smoke autenticado de 56 grupos, consulta-only e
relatório volumétrico de 205 linhas. O PostgreSQL Docker local foi usado sem
reset ou importação; o Supabase remoto não foi acessado.

## Abas administrativas de configuração da Biblioteca (23/12)

A tela de regras passou a usar cinco abas acessíveis com painéis exclusivos e
teclado; os links de tipos de associação e financeiro continuam levando às
telas específicas. O Playwright autenticou fixtures locais, percorreu as cinco
abas, confirmou navegação por seta, acesso restrito ao Financeiro e layout sem
overflow em 390 px. `npm run type-check` e `npm test` passaram, com **829
testes em 82 arquivos**. A primeira tentativa clicou antes da hidratação da
rota; o QA agora espera `networkidle` antes de interagir.

Circulação, multas e lembretes agora têm formulários e salvamentos separados.
Cada Server Action atualiza apenas os campos da aba enviada, evitando substituir
valores de outra aba com dados desatualizados. Testes focados cobrem o escopo
do update e a rejeição de payload vazio.

Na revalidação deste ajuste, `npm test` passou com **859 testes em 86 arquivos**
e `npm run type-check` passou. O Playwright em build standalone atualizado,
porta 3521, percorreu as cinco abas da Biblioteca e as duas abas financeiras,
confirmou RBAC, destinos e viewport de 390 px. A suíte agregada iniciada sem
`GEEF_LOCAL_QA_PORT` parou na etapa 44/47 porque encontrou uma instância antiga
na porta 3501; com `GEEF_LOCAL_QA_PORT=3521`, a etapa de abas passou. A execução
agregada completa foi repetida com `GEEF_LOCAL_QA_PORT=3521` e terminou com
**47/47 comandos aprovados**. Além dos 859 testes e type-check, passou por SQL,
RLS e concorrência, smokes RBAC, cinco abas da Biblioteca, duas abas financeiras,
57 grupos de fluxo autenticado, consulta-only e relatório volumétrico de 205
linhas. O PostgreSQL Docker não foi resetado nem importado e nenhuma chamada
remota foi feita.

## Gravação das configurações financeiras da Biblioteca (23/12)

O teste `tests/admin-library-actions-security.test.ts` comprova os dois lados
do controle: chamadas sem a permissão `pode_financeiro` são recusadas antes de
abrir o cliente do banco; chamadas autorizadas enviam conta e centro de custo
às RPCs próprias de multas e aquisições. A execução direcionada passou com
**100 testes** nesse arquivo. Isso valida o contrato entre os formulários de
configuração e suas Server Actions, sem gravar valores no banco local nem no
Supabase remoto.

## Revalidação integral no runtime de produção local (23/12)

Em uma instância standalone QA isolada na porta 3521, a suíte concluiu
**47/47 comandos**, **854 testes em 86 arquivos**, type-check, RBAC autenticado,
abas de configuração, smoke do módulo com **57 grupos**, consulta-only e
relatórios com 205 registros. O banco Docker não foi resetado e nenhuma chamada
ao Supabase remoto foi feita.

Durante a repetição, a suíte encontrou três fragilidades nas próprias fixtures:
o limite por hora de visitas usava uma conta com eventos recentes; consultas
CQL genéricas colidiam com uma obra sintética MARC persistida; e a expectativa
do RSS exigia um título fora dos 50 itens mais recentes. As fixtures agora
usam conta isolada e termos CQL próprios; o RSS valida o contrato do feed e seu
limite. O smoke financeiro captura e restaura as classificações preexistentes
dos lançamentos, remove contas e centros sintéticos e confirma que não restou
nenhuma dessas classificações. As correções passaram na suíte e no smoke
standalone posterior.

## Campos editoriais CQL e revalidação integrada (23/12)

A busca do OPAC passou a aceitar edição, ano de publicação e classificação
pelos índices CQL locais e aliases `bib.edition`, `bib.dateIssued` e
`bib.classification`. A migration
`20261225090000_biblioteca_opac_cql_campos_editoriais.sql` foi aplicada ao
PostgreSQL Docker local. Testes SQL sintéticos confirmaram busca parcial por
ano, igualdade por edição e comparação integral da classificação; Vitest
validou os três aliases.

`npm run qa:local:library-suite` concluiu **47/47 comandos**, **860 testes em
86 arquivos**, type-check, smoke autenticado de 57 grupos, cinco abas gerais e
duas financeiras, consulta-only e relatórios volumétricos. O primeiro intento
usou por engano um servidor antigo na porta 3501 e falhou ao não encontrar as
abas; a repetição com runtime isolado atualizado na porta 3522 passou. O banco
Docker não foi resetado/importado e o Supabase remoto não foi acessado.
