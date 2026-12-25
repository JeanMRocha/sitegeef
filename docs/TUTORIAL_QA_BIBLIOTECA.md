# Tutorial de QA local — Biblioteca GEEF

## Anexos digitais por tipo de associação

1. No ambiente local, abra **Biblioteca → Associados → Tipos de associação** e crie dois tipos de QA.
2. Em **Biblioteca → Acervo digital**, envie um arquivo de teste e selecione **Tipos de associados**.
3. Marque somente o primeiro tipo e publique o documento.
4. Entre no catálogo público com uma conta QA vinculada a uma pessoa com associação vigente desse tipo. O anexo deve aparecer e baixar.
5. Entre com conta sem associação, com associação vencida ou de outro tipo. O anexo não deve aparecer e o download deve retornar 403.
6. Confira como equipe Biblioteca que o anexo pode ser baixado, e como Financeiro/Livraria que o metadado permanece oculto.
7. Desative o tipo e tente selecioná-lo em novo anexo. O servidor deve rejeitar a seleção; o acesso de uma associação existente continua governado pela vigência dessa associação.

O teste SQL `tests/sql/biblioteca-livraria-rls.sql` verifica a restrição no banco para anônimo, associado autorizado, tipo incompatível e Financeiro. A migration está preparada somente para a cópia local; este tutorial não valida o Supabase remoto.

## Preparar ambiente isolado

No checkout do GEEF, suba o Autoreflex e o Supabase local:

```powershell
npm run autoreflex:start
npm run autoreflex:status
npm run db:local:prepare
npm run db:local:start
npm run db:local:import
npm run dev:local:qa
```

O site local de QA abre em `http://127.0.0.1:3501` e usa as chaves do Supabase
Docker local em memória. Não use a porta 3500 para QA autenticado: o comando
`npm run dev` carrega as variáveis do `.env` do projeto.
O servidor público usa `.next-dev` e o servidor QA usa `.next-local-qa`; os
diretórios separados evitam que a compilação de QA substitua os artefatos da
página pública em `3500`. Evidência da suíte completa está em
[`QA_BIBLIOTECA_SUITE_2026-12-22.md`](QA_BIBLIOTECA_SUITE_2026-12-22.md).

Para executar a suíte longa sem o compilador incremental de desenvolvimento,
use o build de produção local no mesmo diretório QA:

```powershell
npm run start:local:qa -- --port 3501
```

Esse comando consulta novamente as credenciais do Supabase Docker local, gera
`.next-local-qa`, prepara assets do standalone e inicia o servidor standalone
em `3501`. Pare antes qualquer servidor que já esteja usando essa porta. O
comando não vincula nem migra o Supabase remoto. Para iteração rápida de
interface, `npm run dev:local:qa` continua disponível.

As credenciais de QA ficam em `.local-geef/QA_ACCOUNTS.md`, arquivo ignorado
pelo Git. O perfil `fixture-leitura` está vinculado a uma pessoa ativa sintética.
Não copie credenciais do arquivo local para Issues, commits ou documentação.

## Rodar a suíte local completa

Depois de preparar, iniciar e importar o banco uma vez e manter o servidor QA
ativo, execute:

```powershell
npm run qa:local:library-suite
```

O comando confirma que o container Docker local está ativo, que o arquivo de
contas sintéticas existe e que o catálogo QA responde em `GEEF_LOCAL_QA_PORT`
(padrão `3501`). Em seguida executa os testes SQL/RLS, concorrência, Vitest,
type-check e quatro smokes de navegador, incluindo resumo, lista paginada e
exportação da circulação com 205 registros sintéticos, além de relatórios
agregados de inventário, seriados e aquisições. A validação mais recente em
23/12/2026 passou 45 comandos, 823 testes em 82 arquivos, type-check e 56
grupos autenticados de smoke; consulte a
[`evidência integrada mais recente`](QA_BIBLIOTECA_SUITE_COMPLETA_2026-12-23.md).
O
relatório de 22/12 continua disponível como evidência histórica da versão com
27 comandos.
Ele não reseta nem reimporta o banco e não acessa o Supabase remoto. Se algum
passo falhar, a execução para nesse passo e mostra o comando que precisa ser
corrigido antes da próxima rodada.

## Fluxos para testar no navegador

1. Entre com `fixture-biblioteca` e acesse `/admin/biblioteca`.
2. Cadastre uma obra em `/admin/biblioteca/nova-obra`, adicione um exemplar e
   confira o título no catálogo `/biblioteca/livros`.
3. Em `/admin/biblioteca/associados`, crie uma adesão separada dos vínculos GEEF
   e altere o estado para suspenso ou encerrado. Abra **Histórico** e confira
   criação, alterações, operador e horário; tente o mesmo endpoint com
   `fixture-livraria` e confirme a negativa. Em **Tipos de associação**, defina
   30 dias e crie/renove uma adesão sem fim manual; confirme o fim inclusivo em
   30 dias. Informe um fim manual e confirme que ele prevalece.
   Em **Tipos de associação**, desative reservas para um tipo e confirme que
   uma pessoa vigente daquele tipo não consegue criar uma nova. Reative e
   configure limite 1; mantenha uma reserva aguardando ou confirmada e tente
   reservar outra obra. Confirme o bloqueio tanto na conta de leitor como pelo
   fluxo administrativo. Cancele uma reserva aguardando e confirme que a vaga
   volta a ser usada. Pessoas sem associação vigente continuam sem esse teto.
   Confirme uma reserva com exemplar disponível e use **Registrar retirada e
   criar empréstimo**. A ação deve levar titular e exemplar vinculados ao
   formulário; ao concluir, a reserva fica `retirado`, o exemplar `emprestado`
   e há um único empréstimo em aberto. Tente enviar outro titular pelo RPC e
   confirme a recusa.
4. Entre com `fixture-leitura`, abra `/biblioteca/livros`, reserve uma obra e
   acompanhe ou cancele em `/biblioteca/leitor`.
5. Com `fixture-biblioteca`, empreste um exemplar e devolva-o. Se houver fila,
   confirme que a primeira reserva recebe o exemplar antes das seguintes. Abra
   o empréstimo, confira o histórico e teste a renovação. Em `/admin/biblioteca/regras`,
   navegue pelas abas Circulação, Multas, Lembretes, Regras por associação e
   Calendário de fechamentos; Tipos de associação e Financeiro abrem suas telas
   específicas. O teste automatizado `npm run qa:local:library-config-tabs`
   confere esses destinos e a navegação em viewport móvel sem salvar valores.
   reduza temporariamente o limite para uma renovação e confirme que a segunda
   é recusada. Para validar multas, configure R$ 2 por dia e teto de R$ 5, crie
   um empréstimo atrasado e devolva-o; confira a multa em `/admin/biblioteca/multas`.
   Defina dois dias de tolerância: dois dias de atraso não devem gerar cobrança;
   três dias devem registrar um dia cobrado. A indicação de atraso continua ativa
   desde o vencimento, mesmo durante a tolerância.
   e no painel do leitor. Restaure os valores institucionais ao final.
   Para o limite simultâneo, defina 1, mantenha um empréstimo aberto e tente
   emprestar outro exemplar à mesma pessoa; a RPC deve recusar. Devolva o
   primeiro e confirme que uma nova vaga foi liberada. Use 0 para remover o teto.
   Com `fixture-leitura`, abra `/leitor` e renove um empréstimo próprio ainda
   aberto. Confira o novo prazo. A renovação deve falhar se o limite configurado
   tiver sido atingido; uma tentativa de renovar empréstimo de outra pessoa é
   rejeitada pelo banco mesmo que a ação de servidor seja chamada diretamente.
   Abra **Ver histórico de devoluções** e confira a obra sintética
   `Empréstimo devolvido de exemplo`. Tente `?page=999`; a tela deve continuar
   mostrando a última página válida e os registros apenas daquela pessoa. A obra
   `Histórico de outra pessoa QA` deve permanecer oculta.
6. Entre com `fixture-livraria`, crie produto e estoque. Uma venda paga deve
   aparecer em `/admin/financeiro` com origem `livraria`; o perfil Livraria não
   deve abrir os dados financeiros. Registre também uma venda pendente, abra
   `/admin/livraria/vendas-pendentes` e receba-a; confira que aparece uma única
   vez no razão após a confirmação.
   Como `fixture-financeiro`, abra `/admin/financeiro/configuracoes/livraria`,
   selecione uma conta de receita e confira que a classificação se propaga aos
   lançamentos anteriores e aos recebimentos seguintes.
7. Como `fixture-financeiro`, abra `/admin/financeiro/configuracoes/biblioteca`,
   configure conta e centro, receba uma multa em `/admin/financeiro/multas-biblioteca`
   em duas parcelas. Confirme que a primeira mantém o saldo pendente, que a
   segunda quita a multa, que cada parcela aparece no histórico e no razão e
   que repetir a mesma submissão não duplica o movimento.
   Use as abas **Biblioteca** e **Livraria** no topo da área de configurações;
   a tela mostra quando a integração ainda aguarda uma conta oficial. Em QA,
   use somente as contas e os centros sintéticos existentes no banco local.
8. Como `fixture-biblioteca`, abra `/admin/biblioteca/relatorios`, adicione a
   fórmula `Disponibilidade calculada` com expressão
   `(exemplaresDisponiveis / exemplaresTotal) * 100`. Confirme o valor, exporte
   o CSV, abra a versão para impressão e salve a definição. Reabra a definição
   e confira que a fórmula foi preservada. Expressões fora de métricas
   conhecidas ou que dividem por zero são rejeitadas.
9. Na mesma conta, mantenha uma série em `/admin/biblioteca/cadastros`, vincule
   a série a uma obra e busque pelo nome em `/biblioteca/livros`. Confira o
   vínculo e o isolamento: Livraria consulta séries, mas só Biblioteca pode
   criar ou desativar autoridades.
10. Em `/admin/biblioteca/relatorios`, escolha uma dimensão em **Agregar por**.
    Compare obras e exemplares, combine com assunto/localização, exporte CSV,
    abra impressão e salve/reexecute a definição com a mesma agregação.
11. No construtor de relatórios, mantenha **Tendências mensais de circulação**
    selecionada. Confira 12 meses por padrão, compare retirada e devolução,
    aplique datas/localização/assunto e valide a mesma série na impressão e CSV.
8. Entre com o administrador e abra `/admin/usuarios/<id>` para atribuir papéis,
   configurar uma exceção e conferir a trilha de auditoria.
9. Abra `/admin/biblioteca/relatorios` como perfil Biblioteca e confira os
   contadores do acervo e as listas resumidas (até 200 empréstimos). Exporte o
   CSV e confira que ele inclui todos os empréstimos em aberto; os demais perfis
   devem receber bloqueio ao tentar acessar o endpoint de exportação. O teste
   automatizado cobre paginação com 1.001 empréstimos.
10. Selecione apenas **Financeiro da circulação** no relatório, compare multas
    geradas/pendentes com recebimentos do razão e confirme filtros de data,
    localização e assunto. Abra o CSV e a impressão e confira os mesmos totais.
    O perfil Livraria não pode consultar essa agregação.
11. Na lista administrativa da Biblioteca, baixe a bibliografia e os exemplares
    em CSV. Confira que o fixture `QA-BIB-001` aparece uma vez no arquivo de
    exemplares e que o arquivo de bibliografia inclui autores, identificadores,
    campos personalizados, dados editoriais, local de publicação, classificação
    e número de chamada. Confira fornecedor, pedido, datas, fatura e valor em
    reais no CSV de exemplares; confira também o fornecedor em Cadastros do
    catálogo. A importação não altera código existente nem
    gera lançamento no razão.
    Um perfil sem acesso à Biblioteca deve receber HTTP 403.
12. Em uma associação sintética, registre um empréstimo, altere o estado para
    **Suspenso** e compare o cruzamento de associação antes/depois. Confirme o
    snapshot antigo/novo na trilha; movimentos anteriores ao marco de auditoria
    devem cair em **Histórico de situação indisponível**.

## Busca avançada no catálogo público

1. Abra `/biblioteca/livros` no QA local. Use **Buscar no catálogo** para
   procurar um termo em qualquer campo indexado.
2. Expanda **Busca avançada**, preencha dois ou mais critérios e envie. Os
   critérios devem ser combinados; por exemplo, título e autor incompatíveis
   não podem retornar a obra.
3. Confira os filtros de editora, categoria, ISBN/identificador, idioma e série.
   O identificador alternativo sintético `GEEF-QA-ALT-2026` também deve ser
   encontrado pelo campo ISBN/identificador.
4. No campo simples, procure `Acervo sintitico de QA` (grafia incorreta de
   “sintético”). A obra sintética deve aparecer pela busca aproximada. Termos
   de até três caracteres não acionam essa busca.
5. Digite `%` ou `_` no termo. Esses caracteres são tratados como texto literal,
   não como curingas SQL nem como correspondência aproximada. Use **Limpar
   filtros** para voltar ao catálogo completo.
6. O smoke automatizado cria 27 obras temporárias, confere 24 na primeira
   página e 3 na segunda, verifica a contagem e a preservação do filtro e
   remove as obras mesmo quando ocorre uma falha.

## Consulta CQL do OPAC

1. Abra `/biblioteca/livros`, expanda **Busca avançada** e informe uma
   expressão por vez. Os índices `edition`, `publication_year`,
   `classification` e `publication_place` consultam os valores mantidos no
   registro bibliográfico. `resource_type` e `dc.type` consultam o tipo de
   recurso.
2. Para testar os aliases bibliográficos, use
   `>bib="info:srw/cql-context-set/1/bib-v1" bib.edition = "2a edição"`,
   `bib.dateIssued = 1984`, `bib.classification = 133.9` ou
   `bib.originPlace = Londres`. O prefixo atribuído no início vale para os
   índices explicitados depois dele.
3. A relação `=` procura um trecho do valor do campo; `==` e `exact` comparam o
   campo inteiro, ignorando caixa e espaços externos. Combine filtros com
   `AND`, `OR`, `NOT` e parênteses. Uma consulta válida sem resultado mostra a
   lista vazia, sem erro de CQL.
4. `bib.genre` continua fora da allowlist e deve mostrar aviso de campo não
   suportado. O modelo local não tem um campo de gênero independente; não use
   tipo de material ou assunto para simular esse significado.
5. Para validar a implementação sem alterar registros do catálogo, execute
   `npm run db:local:test-opac-cql`. As fixtures sintéticas são revertidas na
   transação. Rode também os testes do parser e da ordenação:

   ```powershell
   npx vitest run tests/public-catalog-cql.test.ts tests/biblioteca-public-cql-sort.test.ts
   npm run type-check
   ```

Os índices refletem o campo local disponível e respeitam obras ativas e
visíveis. A allowlist, a gramática e as comparações estão em
`docs/QA_BIBLIOTECA_OPAC_CQL_2026-12-23.md`.

## Testes automatizados

O teste SQL usa transaction/rollback e as contas locais importadas:

```powershell
npm run db:local:test-rls
npm run db:local:test-reader-renewal
npm run db:local:test-reminders
npm run db:local:test-association-expiry
npm test
npm run type-check
npm run build
npm run migration:gate
```

O teste de renovação cobre RLS de leitura direta, execução autenticada, conta sem
pessoa vinculada, titularidade do empréstimo, limite, fechamentos e trilha de
auditoria. O smoke autenticado inclui a área de leitor, a paginação do histórico,
o fixture de devolução e o viewport móvel. O teste SQL geral cobre acesso
positivo e negativo por perfil, reserva própria, cancelamento, fila FIFO,
estoque, razão financeiro, override RBAC e sincronização do perfil legado.
`migration:gate` consulta o histórico remoto em modo somente leitura e valida o
manifesto; não aplica migrations.

## Versões e commits

Cada etapa funcional deve ter migration registrada em
`supabase/MIGRATION_MANIFEST.json`, replay local, evidência de QA e commit próprio.
Use mensagens curtas por domínio, por exemplo:

```text
feat(biblioteca): permitir reserva pelo leitor
fix(rbac): sincronizar papel ao mudar perfil legado
```

Antes de integrar uma etapa, confira `git status --short`, `git diff --check` e
se `.local-geef/` ou `QA_ACCOUNTS.md` não entraram no commit.

## Limites conhecidos

- A conta contábil de receita da Livraria ainda precisa ser definida pela
  instituição; os lançamentos originados ficam sem `conta_id` até essa decisão.
- A elegibilidade para empréstimos é configurável para a única Biblioteca GEEF;
  a regra operacional deve ser mantida na configuração própria da Biblioteca.
- Migrations desta implementação estão preparadas e validadas localmente; não
  foram aplicadas ao projeto Supabase remoto.

## Localizar pessoa pela carteirinha no empréstimo

1. Entre com `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/emprestimos/novo`.
2. Leia ou digite um código emitido, por exemplo `GEEF-BIB-00000001`, e
   pressione Enter (ou **Localizar**).
3. Confirme que a pessoa ativa aparece selecionada e que a mensagem informa a
   vigência da associação. Códigos inválidos/inexistentes e pessoas inativas
   devem deixar o seletor sem nova seleção e mostrar uma mensagem explicativa.
4. A seleção identifica a pessoa; o registro do empréstimo ainda valida no RPC
   as regras de elegibilidade configuradas para a Biblioteca GEEF.

A busca foi verificada em Chromium contra o Supabase Docker local em
21/12/2026: HTTP 200, pessoa `Leitor Associado QA` selecionada para
`GEEF-BIB-00000001` e nenhuma exceção de página. A leitura de código físico
precisa ser confirmada com o leitor usado na unidade.

O mesmo fluxo está disponível em `/admin/biblioteca/reservas/nova`. Confirme
que o leitor ativo é selecionado antes de escolher a obra; a política de
empréstimo continua sendo aplicada quando a retirada for registrada.

## Consultar a própria associação e carteirinha

1. Entre com `fixture-leitura@geef.local` e abra `/leitor/associacao` (ou use
   **Minha associação e carteirinha** na área `/leitor`).
2. Confirme o tipo, a vigência, o estado e o código Code 39 da associação ligada
   à conta. Use **Imprimir minhas carteirinhas** para abrir o fluxo de impressão.
3. Confirme que a associação de `Leitor Associado QA`, pertencente a outra
   pessoa, não aparece. Como `fixture-admin@geef.local` (conta sem pessoa
   vinculada), a rota deve mostrar o estado vazio sem receber dados de outra
   pessoa.
4. A rota deve redirecionar uma sessão não autenticada para o login. A RPC não
   recebe `pessoa_id` e a role `authenticated` não pode consultar diretamente
   `biblioteca_associacoes`.
5. Rode `npm run db:local:test-reader-association` e
   `npm run qa:local:library-module` para validar o isolamento SQL e a tela em
   Chromium, incluindo largura móvel de 390 px.

## Metadados públicos e RSS do catálogo

1. Abra `/biblioteca/livros` e selecione o título `Acervo sintético de QA`.
   A página `/biblioteca/livros/<id>` deve apresentar os dados bibliográficos
   públicos e uma tag JSON-LD `Book` com título, autoria e ISBN.
2. Confira **Assinar atualizações (RSS)** e abra `/api/biblioteca/rss`. A
   resposta deve ser RSS 2.0, incluir o registro ativo e escapar caracteres XML.
3. O teste automatizado `npm run qa:local:library-module` valida o detalhe e o
   feed; `npm test` cobre a serialização e evita que texto de catálogo encerre
   o elemento `script` JSON-LD.
4. Na obra sintética, confirme que a capa local aparece na lista e no detalhe.
   URLs HTTP, domínios arbitrários e buckets privados não devem ser carregados;
   a política está coberta em `tests/biblioteca-public-metadata.test.ts`.

## Dados editoriais da obra

1. Entre como `fixture-biblioteca@geef.local` e crie ou edite uma obra.
2. Preencha **Edição**, **Ano de publicação** e **Descrição física**. O ano
   deve ficar entre 1000 e 2200; os campos são opcionais.
3. Salve e abra `/biblioteca/livros`. A edição, o ano e a descrição física
   preenchidos devem aparecer na ficha pública.
4. Repita a gravação com o perfil da Livraria: os campos editoriais devem ser
   recusados tanto pela RPC quanto por uma atualização direta no banco.
5. Ano fora do intervalo deve falhar sem alterar os dados que já estavam
   salvos. A migration desta etapa está `prepared_local`; não aplicar no remoto
   sem passar pelo gate de migrations.

## Situações configuráveis de exemplares

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/situacoes`.
2. Crie `em_reparo`, marque **Impede empréstimo** e deixe a opção de inventário
   incluída. Renomeie o status e confirme que os formulários mostram o novo nome.
3. Abra `/admin/biblioteca/emprestimos/novo`: um exemplar com `em_reparo` não
   pode ser selecionado nem aceito pela RPC de empréstimo.
4. Crie outro status com **Ignorar no inventário**, atribua-o ao exemplar e
   inicie inventário filtrado por esse status. O snapshot deve excluir a cópia.
5. Tente editar ou importar os estados `emprestado` e `reservado`; esses códigos
   devem ser recusados fora dos fluxos de circulação.
6. Entre como `fixture-livraria@geef.local`: a leitura e a escrita do catálogo
   de regras devem ser negadas pelo RLS.

O teste de integração automatizado repete o bloqueio de empréstimo, a exclusão
do snapshot e a negação de leitura pela Livraria em `npm run db:local:test-rls`.

## Periodicidades de periódicos

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/seriados/frequencias`.
2. Crie `qa_cada_10_dias`, unidade **Dias**, quantidade **10**.
3. Em `/admin/biblioteca/seriados`, crie uma assinatura com a nova frequência e
   um fim trinta dias depois do primeiro fascículo.
4. Confirme quatro previsões: dia inicial, +10, +20 e +30. Gere previsões outra
   vez e confirme que não há duplicações.
5. Tente desativar a periodicidade vinculada; a ação deve recusar. Altere seu
   nome e confirme que os fascículos existentes continuam com as mesmas datas.
6. Entre como `fixture-livraria@geef.local`: leitura e escrita do cadastro devem
   ser negadas pelo RLS.

## Pedidos de aquisição

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/aquisicoes`.
2. Crie um rascunho com fornecedor ativo, adicione uma obra com quantidade 2 e
   preço unitário opcional. Confirme que um segundo título pode ser adicionado
   ao mesmo pedido.
3. Registre duas cotações completas, cada uma com preço para todos os itens,
   usando fornecedores diferentes e informando o frete. Tente aprovar antes de
   escolher uma proposta e confirme que o pedido permanece solicitado. Selecione
   a proposta alternativa e confirme
   que fornecedor e preços do pedido foram atualizados, mantendo as duas
   propostas no histórico.
4. Execute `npm run db:local:test-rls`; o teste marca uma proposta como vencida
   e confirma que a seleção é recusada. Envie o pedido e aprove-o. Antes da
   aprovação, o recebimento deve ser recusado; depois dela, receba uma unidade e
   confirme estado parcial.
5. Receba a unidade restante. Confirme o estado recebido e os exemplares
   disponíveis, com código, fornecedor, pedido, data e preço no registro.
6. Tente cancelar outro rascunho sem motivo: a ação deve ser recusada. Cancele
   com justificativa e confirme os eventos de auditoria.
7. Entre como `fixture-livraria@geef.local`: pedidos, cotações e seus itens
   devem ficar invisíveis e as funções de escrita devem recusar o perfil.

O teste automatizado exercita cotações concorrentes, seleção e atualização de
preços/fornecedor, solicitação, aprovação, recebimento parcial e completo,
geração de exemplares e isolamento da Livraria por RLS.

## Relações controladas entre assuntos

1. Entre como `fixture-biblioteca@geef.local`, abra Cadastros do catálogo e
   escolha **Gerenciar relações entre assuntos**.
2. Crie uma relação de assunto específico para um termo mais amplo e confirme
   que ela aparece na tabela. Relações “Termo relacionado” e “Ver também”
   devem aparecer nos dois sentidos.
3. Monte uma cadeia A → B → C e tente acrescentar C → A como termo mais amplo;
   a operação deve ser recusada para impedir ciclo.
4. Remova uma referência bidirecional e confirme que os dois sentidos somem.
5. Entre como `fixture-livraria@geef.local`: a lista deve ficar vazia e as
   alterações devem ser recusadas no banco.

## Vários assuntos por obra

1. Entre como `fixture-biblioteca@geef.local`, abra uma obra e escolha
   **Gerenciar múltiplos assuntos**.
2. Marque três assuntos e selecione um como principal. Salve e confirme no
   OPAC que os três assuntos ativos aparecem na ficha.
3. Pesquise no catálogo público por um dos assuntos secundários e confirme que
   a obra aparece. A categoria principal anterior deve continuar preenchida
   para telas e relatórios legados.
4. Desmarque o assunto principal e selecione outro assunto principal. Confirme
   que a obra continua com exatamente um assunto principal.
5. Entre como `fixture-livraria@geef.local`: os assuntos vinculados a obras
   compartilhadas podem ser lidos, mas a atribuição e alteração devem ser
   recusadas.

## Intercâmbio de catálogo SLiMS P2P

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/catalogo-remoto`.
2. Em **Servidores SLiMS P2P**, cadastre o nome e a URL base HTTPS de uma
   instalação SLiMS de QA autorizada. O cadastro recusa HTTP, credenciais,
   porta fora de 443 e destinos que resolvam para redes privadas.
3. Selecione a fonte ativa, pesquise por palavra-chave, título, autor ou ISBN e
   confirme que os registros MODS aparecem como prévia. Use **Revisar e criar
   obra** e confira que nenhum registro entra no catálogo antes de confirmar o
   formulário.
4. Desative a fonte. Ela deve sair das opções de pesquisa sem ser apagada;
   reative-a para voltar a aparecer.
5. Tente cadastrar `https://127.0.0.1` e `https://169.254.169.254`; o fluxo deve
   recusar os endereços. Uma fonte cuja DNS passe a apontar para endereço
   privado também deve ser recusada na consulta, que fixa o IP público validado
   e não segue redirecionamentos.
6. Entre como `fixture-livraria@geef.local`: a tela, cadastro, ativação e
   desativação devem ser negados pela permissão do módulo e pelo RLS.

`npm run db:local:test-p2p-rls` verifica a permissão positiva da Biblioteca e
nega a leitura e inserção pela Livraria com claims sintéticas. Os testes em
`tests/biblioteca-slims-p2p-client.test.ts` cobrem os bloqueios de endereço e os
limites do XML/resposta.

## Concorrência de circulação e fila

Com o Supabase Docker local ativo e os fixtures importados, execute:

```powershell
npm run db:local:test-concurrency
```

O script abre sessões PostgreSQL simultâneas e confirma que apenas uma retirada
vence quando duas sessões disputam o mesmo exemplar, que o limite por pessoa
continua valendo quando duas sessões tentam emprestar cópias diferentes e que
reservas simultâneas recebem posições FIFO distintas. Duas devoluções
concorrentes do mesmo empréstimo não duplicam o encerramento nem o despacho:
só a primeira reserva recebe o exemplar. O script cria pessoas e obras
sintéticas temporárias, restaura a configuração de circulação e remove os
registros ao terminar.

Para validar a tela e o CSV com alto volume, mantenha o servidor de QA local
ativo (`npm run dev:local:qa`) e execute:

```powershell
npm run qa:local:library-report-volume
```

O fluxo autentica o perfil Biblioteca, cria 205 empréstimos locais, exige 200
linhas na lista resumida e 205 no CSV, confere a largura móvel e grava capturas
ignoradas pelo Git em `.local-geef/`. Os registros e a configuração de limite
são restaurados mesmo quando a validação falha.

Para verificar as rotas administrativas principais sem alterar dados, mantenha
o mesmo servidor ativo e execute:

```powershell
npm run qa:local:library-module
```

O smoke verifica o OPAC público e autentica como `fixture-biblioteca@geef.local`, abre 19 rotas da
Biblioteca, depois autentica como `fixture-financeiro@geef.local` para verificar
o painel Financeiro e o razão com filtros de origem. As rotas exigem resposta
HTTP 200, permanência na rota, um único título principal visível e nenhuma
exceção JavaScript no navegador. No formulário de empréstimo, também confirma
que o prazo sugerido pelo calendário está preenchido; em Regras, confere os
campos de data e motivo. No acervo digital, valida a opção de visibilidade para
associados e que o envio fica bloqueado quando não há tipo de associação ativo.
Em Associados, verifica a coluna de circulação e a ação de bloqueio/liberação.
Na importação CSV, valida a prévia, importa e exporta uma obra sintética com
capa Open Library, confirma o round-trip e rejeita uma origem externa não
permitida; a limpeza remove a obra e o registro do catálogo.
Na devolução rápida, cria um empréstimo temporário, envia seu código, confirma
no banco a devolução e a liberação do exemplar e verifica que uma repetição é
recusada. A limpeza remove o empréstimo, a cópia e os registros de catálogo.
Como Financeiro, cria conta de receita e centro de custo sintéticos, configura
a integração da Livraria pela tela, cria uma venda pela RPC real e confirma a
classificação, o filtro e o detalhe somente leitura no razão. Também grava os
mapeamentos sintéticos para multas e despesas de aquisição na tela da Biblioteca.
A limpeza remove produto e movimentos, restaura as duas configurações anteriores
e apaga os cadastros QA mesmo quando alguma verificação falha.
As páginas verificadas em celular devem caber em 390 px sem overflow horizontal
do documento. As capturas desktop e móvel de Regras
ficam em `.local-geef/qa-biblioteca-calendario.png` e
`.local-geef/qa-biblioteca-calendario-mobile.png`.

Para verificar o calendário de fechamentos, execute `npm run
db:local:test-calendar`. O teste confirma que um prazo que cair em data
fechada é avançado tanto no cálculo sugerido quanto na criação do empréstimo,
e que o usuário da Livraria não consegue ler nem alterar o calendário.

## Lembretes por e-mail

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/regras`.
2. Confira que os lembretes começam desativados. Defina as antecedências para
   empréstimos e associações, marque **Ativar lembretes da Biblioteca** e salve.
   O valor zero significa avisar no dia do vencimento.
3. Execute `npm run db:local:test-reminders`. O teste confirma geração de
   vencimento próximo, atraso e fim de associação; idempotência; exclusão de
   pessoas sem autorização; cancelamento depois de renovação/retirada de
   consentimento; e bloqueio a usuários autenticados sem papel de serviço.
4. Desative os lembretes e salve. Uma próxima execução do dispatcher cancela os
   e-mails da Biblioteca que ainda estiverem pendentes.

O encerramento automático das associações roda no dispatcher agendado. O dia
final cadastrado permanece vigente até o fim; no dia seguinte, o estado passa
para **Encerrado** e o histórico registra a transição. Execute
`npm run db:local:test-association-expiry` para confirmar idempotência, proteção
de associações suspensas e vigentes, autorização de service role e auditoria.

O teste usa e-mails `qa.geef.local` e executa em transaction/rollback; não
conecta ao Resend nem envia mensagens. A entrega depende da secret obrigatória,
do dispatcher agendado e da configuração do provedor no ambiente real.

## Contador de visitas

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/visitas`.
2. Registre uma quantidade positiva de visitantes. A tela deve atualizar os
   totais do período e a linha do dia escolhido.
3. Faça uma correção negativa menor ou igual ao total registrado e informe uma
   justificativa. O total deve refletir a correção; ajuste sem justificativa ou
   abaixo de zero deve ser recusado.
4. Execute `npm run db:local:test-visitas`. O teste verifica consulta e
   registro sob RBAC, validação de data e quantidade, correção sem saldo
   negativo, falta de leitura direta e bloqueio à conta de leitor.
5. Confira que o formulário não pede nome, documento, e-mail ou IP. A tabela
   guarda só categoria, quantidade, operador e data/hora de registro.

## Exportação CSV de associados

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/associados`. Use a busca por nome ou código de carteirinha
   e selecione **Exportar CSV**.
2. Confirme que o download mantém o filtro e inclui nome, código, tipo, estado,
   bloqueio de circulação e vigência. E-mail, documento e observações não
   devem aparecer no arquivo.
3. Entre como `fixture-financeiro@geef.local` e solicite diretamente
   `/api/admin/biblioteca/associados/exportar`. A resposta deve ser 403, mesmo
   sem o link de exportação na tela.
4. Execute `npm run db:local:test-associacao-export`. O teste cobre execução
   anônima, permissão de consulta sem operação, Financeiro, limites de busca e
   lote.
5. A rota exporta em lotes de até mil e recusa resultados acima de 100 mil
   linhas; a geração do CSV neutraliza valores que poderiam ser interpretados
   como fórmulas por planilhas.

## Perfil com somente consulta

1. Inicie o Supabase local e o runtime de QA da Biblioteca em `localhost:3501`.
2. Execute `npm run qa:local:library-consult-only`. O script aplica overrides
   RBAC temporários ao fixture `fixture-biblioteca@geef.local`, confirma no
   PostgreSQL que consulta está permitida e operação negada, e autentica no
   runtime local.
3. Confirme que catálogo remoto e acervo digital abrem, mas não exibem cadastro
   de fontes P2P, criação de obras, upload, publicação ou exclusão. A API de
   upload deve responder HTTP 403 para essa sessão.
4. O script restaura os overrides anteriores ao terminar, inclusive quando uma
   verificação falha. O teste usa apenas o Supabase Docker local e não altera
   usuários ou permissões remotos.

Validação local anterior em 22/12/2026: `npm run qa:local:library-suite` concluiu os 20
passos daquela rodada, com type-check, smoke de 36 fluxos autenticados, controle de acesso
anônimo em 46 páginas administrativas e 15 handlers de API, além do volume de
relatórios (200 linhas no resumo, 25 por página na lista completa e 205 em cada
CSV, sem overflow horizontal a 390 px). Os fluxos autenticados incluem
paginação real do OPAC com 27 obras temporárias
(24 + 3), contagem total e filtros preservados, exportação mínima de associados
com negação ao perfil Financeiro, devolução rápida com rejeição de repetição, e
registro/correção de visita pela interface; a limpeza das fixtures foi
confirmada. A suíte Vitest passou 354 testes após cobrir permissões de operação
e exportação de associados. `npx --yes deno check
supabase/functions/send-pending-notifications/index.ts` também passou. Nenhum
e-mail real foi enviado e nenhuma migration foi aplicada ao projeto remoto.

Reexecução local em 22/12/2026: a suíte passou 21 comandos após incluir o
perfil com somente consulta. Vitest passou 364 testes, o type-check passou, o
smoke confirmou 39 grupos e o teste de volume verificou 205 linhas nos CSVs e
ausência de overflow em 390 px. O teste consulta-only confirmou HTTP 403 no
upload e restaurou os overrides anteriores; a consulta final encontrou zero
overrides temporários para o fixture de Biblioteca.

Nova rodada em 22/12/2026: o filtro do OPAC por exemplares disponíveis foi
aplicado pelo fluxo local de migrations, sem reset ou importação. A suíte passou
22 comandos; Vitest passou 367 testes e o smoke autenticado validou 40 grupos,
incluindo três obras elegíveis no filtro. A RPC pública funcionou para a sessão
anônima enquanto `SELECT` direto em `public.exemplares` permaneceu revogado. O
registro completo está em
[`QA_BIBLIOTECA_OPAC_DISPONIBILIDADE_2026-12-22.md`](QA_BIBLIOTECA_OPAC_DISPONIBILIDADE_2026-12-22.md).

Para validar visibilidade e destaque do OPAC, siga
[`QA_BIBLIOTECA_OPAC_VISIBILIDADE_DESTAQUE_2026-12-22.md`](QA_BIBLIOTECA_OPAC_VISIBILIDADE_DESTAQUE_2026-12-22.md).
O roteiro cobre filtros administrativos, página inicial, acesso direto a obra
oculta e negativa da Livraria; o teste SQL é `npm run
db:local:test-opac-visibility`.

## Alçadas de aprovação de aquisições

1. Entre como administrador e abra `/admin/biblioteca/aquisicoes`.
2. Cadastre uma faixa com nome e limite máximo. O sistema cria uma permissão
   RBAC própria; em **Usuários → Papéis e permissões**, atribua essa permissão
   ao papel que aprova pedidos naquela faixa.
3. Cadastre faixas com limites distintos. A aprovação escolhe o menor limite que
   cobre a soma dos preços dos itens e o frete da cotação selecionada. Se os
   preços estiverem incompletos ou o total exceder todas as faixas ativas, a
   aprovação é recusada no banco.
4. Desative temporariamente uma faixa para retirar a autorização sem apagar a
   permissão, atribuições ou histórico. Sem nenhuma faixa ativa, a permissão
   geral de aprovação continua seguindo o comportamento anterior.
5. Execute `npm run db:local:test-acquisition-tiers`. O teste cria e desativa
   faixas em transaction/rollback, confirma negação ao operador da Biblioteca,
   permissão RBAC por faixa, inclusão do frete no limite, bloqueio acima da
   maior faixa, trilha de alteração e compatibilidade sem faixas.

O teste usa somente o Supabase Docker local. Os limites reais são política da
instituição e não são pré-configurados pelo módulo.

## Orçamento de aquisições da Biblioteca

1. Entre como `fixture-financeiro@geef.local` e abra
   `/admin/financeiro/configuracoes/biblioteca`. Configure o centro de custo
   usado pela despesa das aquisições.
2. Abra `/admin/financeiro/orcamentos-biblioteca` e cadastre orçamento com nome,
   período, limite aprovado e o mesmo centro de custo da integração.
3. Como perfil autorizado a aprovar aquisições, solicite um pedido com todos os
   preços. A aprovação reserva o total dos itens e o frete no orçamento
   aplicável. Se o saldo não cobrir o pedido, ele permanece solicitado.
4. Como Financeiro, registre pagamento parcial. A parcela passa a realizado e
   o saldo ainda não pago continua reservado. Ao cancelar o pedido, somente o
   saldo não pago é liberado.
5. O Financeiro pode alterar nome/limite sem deixar o limite abaixo do valor
   usado, ou desativar o orçamento para impedir novos compromissos. Período e
   centro de custo são preservados depois do primeiro compromisso.
6. Abra **Histórico e auditoria** para conferir criação, alteração,
   desativação, reservas e parcelas, com atalhos para os pedidos correspondentes.
7. Execute `npm run db:local:test-acquisition-budget`. A suíte transacional
   valida acesso financeiro, limite, reserva, pagamento parcial, liberação,
   auditoria, períodos sobrepostos e o fluxo sem orçamento configurado.
8. Execute `npm run db:local:test-acquisition-budget-concurrency`. Duas sessões
   aprovam simultaneamente pedidos acima do saldo conjunto; apenas a primeira
   reserva é confirmada e a outra aguarda o lock antes de ser recusada.

O banco local reverte os registros de QA. Nenhum orçamento, limite ou período é
criado como política institucional padrão.

## Relatório financeiro de aquisições da Biblioteca

1. Entre como `fixture-financeiro@geef.local` e abra
   `/admin/financeiro/aquisicoes-biblioteca/relatorio`.
2. Escolha data inicial/final para filtrar pagamentos pela data efetiva. O total
   pago, parcelas e pedidos pagos respeitam o período; valor aprovado e saldo em
   aberto são a posição atual de pedidos não cancelados, sem filtro de data.
3. Compare a tabela por mês e forma de pagamento. Pedidos cancelados não entram
   no saldo atual, mas seus pagamentos anteriores continuam no total pago do
   período.
4. Use **Exportar CSV** e confira o cabeçalho, a linha de posição atual e o
   cabeçalho HTTP `private, no-store`. Como perfil Biblioteca ou sem sessão,
   tente chamar `/api/admin/financeiro/aquisicoes-biblioteca/relatorio`; a API
   deve negar o acesso com HTTP 403.
5. Envie uma data impossível, como `from=2027-02-30`, ao endpoint; a exportação
   deve retornar HTTP 400. Na página, confirme o alerta de validação e a ausência
   do link **Exportar CSV** enquanto o período estiver inválido. O teste unitário
   `tests/biblioteca-acquisition-finance-report.test.ts` cobre soma em centavos,
   filtros inclusivos, agrupamento e cancelamento.

O resumo usa pagamentos conciliados do subledger de aquisições. O relatório
operacional da Biblioteca segue sem preços, pagamentos ou saldo financeiro.

## Padrões de código de exemplar em lote

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/cadastros/padroes-codigo`.
2. Cadastre um nome e um prefixo ou sufixo, por exemplo `Acervo geral`, `BIB-`
   e largura 5. A próxima sequência será `BIB-00001`, `BIB-00002` e assim por
   diante. O padrão não cria códigos antes de gerar um lote.
3. Abra uma obra e use **Gerar exemplares em lote**. Escolha o padrão ativo,
   quantidade (até 500), localização, conservação e origem.
4. A geração reserva a sequência dentro da transação. Códigos digitados
   manualmente ou emitidos por outro padrão são ignorados; o contador só é
   atualizado se o lote inteiro for criado.
5. Desative o padrão para impedir novas gerações. A sequência e os exemplares
   existentes permanecem preservados. O cadastro manual e a importação CSV
   continuam disponíveis para outros fluxos.
6. Execute `npm run db:local:test-exemplar-code-pattern` para conferir colisão
   com código manual, continuidade da sequência, limite, padrão inativo, RBAC,
   ausência de escrita direta e bloqueio de execução anônima.
7. Execute `npm run db:local:test-exemplar-code-pattern-concurrency`. Duas
   sessões devem aguardar o lock e gerar códigos únicos com contador contínuo.

## Resumo de inventário nos relatórios

1. Entre como `fixture-biblioteca@geef.local` e abra
   `/admin/biblioteca/relatorios`.
2. Em **Conjuntos**, selecione **Inventário do acervo** e escolha o período.
   Localização e assunto/categoria correspondem ao escopo gravado quando cada
   sessão foi iniciada; o relatório não usa a situação atual do exemplar para
   reclassificar uma sessão antiga.
3. Consulte sessões por estado e os totais de exemplares esperados,
   localizados, não localizados, extras e pendentes.
4. Use **Exportar CSV**, **Baixar PDF** ou **Versão para impressão**. O conjunto
   contém somente valores agregados, sem título livre, nome, operador, código
   ou observação de inventário.
5. Execute `npm run db:local:test-report-inventory`. O teste verifica os totais,
   rejeita período invertido e confirma que a conta de leitura não consegue
   consultar a RPC.

Uma ausência no relatório continua sendo uma divergência a revisar. Não apaga
exemplar nem altera sua situação.


Na tela /admin/biblioteca/regras, use as abas de navegação para abrir Circulação, Multas, Lembretes, regras específicas ou calendário. O administrador com pode_biblioteca_operar define os valores e salva as regras; o perfil de consulta pode visualizar os valores, mas não os altera. Tipos de associação e financeiro ficam em suas telas específicas e mantêm as permissões próprias.
