# OAI-PMH do catálogo público GEEF

## Endpoint e formato

O provedor OAI-PMH 2.0 está em `/api/biblioteca/oai-pmh` e aceita HTTP GET e
POST `application/x-www-form-urlencoded`. O formato disseminado é `oai_dc`,
com elementos Dublin Core simples. O repositório publica o conjunto
`biblioteca-publica`, composto por todas as obras ativas do catálogo. A
visibilidade do OPAC controla a navegação do site; não exclui uma obra ativa da
coleta bibliográfica OAI-PMH.

São implementados os seis verbos do protocolo: `Identify`,
`ListMetadataFormats`, `ListSets`, `GetRecord`, `ListIdentifiers` e
`ListRecords`. Listas retornam até 100 registros por resposta. O PostgreSQL
seleciona uma página de IDs por ordem estável e calcula o total sem carregar o
catálogo completo na aplicação; a camada Node carrega os metadados somente para
os IDs daquela página. Quando há mais páginas, o endpoint usa `resumptionToken`
opaco assinado com HMAC-SHA-256. A
assinatura usa a chave de serviço Supabase disponível somente no servidor e é
validada em tempo constante. O cursor, o verbo e os filtros são rejeitados se
forem alterados; rotacionar a chave invalida tokens ainda não consumidos. O
filtro `from`/`until` usa
datas inclusivas no formato `YYYY-MM-DD`; `set` aceita
`biblioteca-publica`.

Exemplos:

```text
/api/biblioteca/oai-pmh?verb=Identify
/api/biblioteca/oai-pmh?verb=ListMetadataFormats
/api/biblioteca/oai-pmh?verb=ListSets
/api/biblioteca/oai-pmh?verb=ListRecords&metadataPrefix=oai_dc
/api/biblioteca/oai-pmh?verb=ListIdentifiers&metadataPrefix=oai_dc&from=2026-01-01
```

O identificador OAI usa o hostname de `NEXT_PUBLIC_SITE_URL` e o UUID da obra
(na ausência dessa configuração, usa o hostname da requisição). O
datestamp vem de `catalogo_livros.atualizado_em` e tem granularidade diária.
Alterações de assuntos, identificadores, marcadores e campos personalizados
atualizam esse valor, assim como alterações no registro bibliográfico.
`Identify` consulta e mantém em cache por até 60 segundos somente o UUID e o
datestamp mais antigo entre as obras ativas exportáveis, mesmo quando ocultas
do OPAC; não carrega os metadados ou
exemplares do catálogo para calcular a identificação do repositório.

## Privacidade e limites

- O provedor exporta metadados bibliográficos de obras ativas, inclusive as
  ocultas da navegação OPAC. Não expõe empréstimos, leitores, multas, valores de
  compra, dados de fornecedores ou anexos privados.
- Campos personalizados entram somente se ativos e marcados para exibição no
  OPAC; o crosswalk `oai_dc` inclui os campos bibliográficos públicos definidos
  pelo catálogo.
- O repositório não conserva tombstones de registros excluídos e informa
  `deletedRecord=no`.
- As páginas são consultadas no banco por chamada. Um harvest incremental
  repetido no mesmo dia pode reencontrar registros cujo datestamp diário
  coincide com o limite inclusivo; clientes devem deduplicar pelo identificador
  OAI.
- O endpoint rejeita URLs maiores que 8 KiB antes de consultar o catálogo e
  limita corpos POST a 8 KiB, aceitando apenas
  `application/x-www-form-urlencoded`.
- Z39.50/SRU e cópia de catalogação remota permanecem fora desta etapa, pois
  dependem de serviços de bibliotecas externas e configuração de origem.

## QA e evolução

`tests/biblioteca-oai-pmh.test.ts` cobre verbos, Dublin Core, escape XML,
intervalo de datas, paginação, retomada, adulteração de token, rotação da chave
e códigos de erro. O teste SQL
`tests/sql/biblioteca-livraria-rls.sql` confirma que alterar um campo público
avança o datestamp. A migration do datestamp está em
`20261223250000_biblioteca_oai_pmh_datestamps.sql` e permanece preparada para
aplicação local; nenhuma alteração remota é feita aqui.
`tests/biblioteca-oai-identify-query.test.ts` confirma que `Identify` seleciona
somente uma linha, aplica os filtros de publicação e falha fechado se a consulta
agregada mínima não puder ser executada.
`tests/sql/biblioteca-oai-paginacao.sql`, executado por
`npm run db:local:test-oai-pagination`, valida contagem, cursor de offset,
filtros inclusivos, inclusão de obras ativas ocultas do OPAC e execução exclusiva por
`service_role`. A função de página está em
`20261225080000_biblioteca_oai_paginacao.sql`; ela não foi aplicada ao Supabase
remoto.
