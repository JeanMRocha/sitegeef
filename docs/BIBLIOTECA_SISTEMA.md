# Sistema da Biblioteca

## Busca e indexação

A busca pública inclui campo simples em título, autor, editora, categoria,
idioma, série, ISBN e identificadores alternativos. A busca avançada combina
filtros por título, autor, editora, categoria, ISBN/identificador, idioma e
série. Os critérios são aplicados juntos no PostgreSQL; curingas fornecidos no
texto são escapados e as consultas retornam somente registros ativos. A busca
simples também tolera erros de digitação com similaridade trigram (limiar 0,42)
nos campos bibliográficos e assuntos. Termos curtos e entradas com curingas não
usam a correspondência aproximada, preservando a busca literal. Índices GIN
trigram são mantidos pelo PostgreSQL; não há rotina manual de reindexação do
catálogo nem serviço externo de pesquisa. O teste SQL valida grafia aproximada,
busca literal e os filtros combinados.

Cada registro ativo do catálogo tem uma página pública em
`/biblioteca/livros/<id>`, com os dados bibliográficos publicados como
Schema.org `Book` em JSON-LD. O feed RSS 2.0 em `/api/biblioteca/rss` lista
somente registros públicos ativos e usa os mesmos dados catalográficos do
provedor OAI-PMH. O link de assinatura fica visível na página do catálogo.
Descrições e títulos são escapados para XML, e JSON-LD impede que texto de
catálogo feche a tag de script.

O OPAC renderiza capas locais em `/brand/`, capas HTTPS de Google Books e Open
Library e objetos públicos do bucket de capas do Supabase. A lista é explícita:
URLs arbitrárias e HTTP não são carregados no navegador. As imagens usam
`no-referrer`, e fontes externas não recebem o endereço da página GEEF como
referência.

Cada ficha do catálogo tem controles independentes para **visível no OPAC** e
**em destaque na página inicial**. Ocultar uma obra remove a ficha das buscas,
da lista paginada e do acesso direto ao detalhe público, sem inativar a obra no
feed RSS, sem inativar a obra no cadastro administrativo nem alterar exemplares,
estoque ou os intercâmbios OAI-PMH/P2P. O destaque só vale para uma obra ativa e visível; a página inicial
mostra até seis obras selecionadas e omite a seção quando não há destaques.
Somente quem possui `pode_biblioteca_operar` pode alterar essas opções, com a
regra verificada também pela função SQL. Os filtros administrativos do catálogo
podem localizar obras ocultas e destacadas. QA e roteiro estão em
[`QA_BIBLIOTECA_OPAC_VISIBILIDADE_DESTAQUE_2026-12-22.md`](QA_BIBLIOTECA_OPAC_VISIBILIDADE_DESTAQUE_2026-12-22.md).

O catálogo público carrega 24 obras por página (ajustável na chamada do
serviço, até 100) por meio da função SQL
`biblioteca_buscar_catalogo_publico_paginado_com_disponibilidade`.
O PostgreSQL aplica os mesmos filtros da busca avançada, calcula o total e
ordena de forma estável por título e identificador. A pessoa leitora pode
escolher título de A a Z ou de Z a A; a paginação inverte os blocos sem carregar
todo o catálogo para a memória. Os links preservam filtros e ordenação; páginas
além do fim são redirecionadas para a última página válida. A paginação do
catálogo também pode restringir resultados a obras com ao menos um exemplar em
situação ativa e liberada para empréstimo. O filtro é aplicado antes da
contagem e da paginação; os links preservam filtros e ordenação. A página pública
recebe os IDs elegíveis por uma RPC e não tem leitura direta da tabela de
exemplares. A ordenação e os filtros da lista não alteram os conjuntos completos
usados pelo RSS e pelo OAI-PMH. A migration, o teste SQL e o QA do navegador
estão documentados em
[`QA_BIBLIOTECA_OPAC_DISPONIBILIDADE_2026-12-22.md`](QA_BIBLIOTECA_OPAC_DISPONIBILIDADE_2026-12-22.md).

Não execute `REINDEX` como tarefa rotineira. Use manutenção de índice apenas
após diagnóstico de corrupção ou bloat pelo responsável técnico do banco.

## Backup e restauração

O GEEF não expõe backup de produção pela tela da Biblioteca. O banco é gerido
no projeto Supabase e a retenção/recuperação disponíveis devem ser verificadas
no painel do projeto, conforme o plano contratado. Antes de migrations em
produção, siga [INSTITUICAO_MIGRATION_RUNBOOK.md](INSTITUICAO_MIGRATION_RUNBOOK.md)
e faça uma cópia externa validada com `pg_dump` quando houver URL direta e
ferramentas disponíveis. Nunca grave URLs, senhas ou dumps de produção no Git.

Para desenvolvimento local, `npm run db:local:backup` cria um dump completo do
PostgreSQL Docker com manifesto SHA-256 em `.local-geef/backups/`.
`npm run db:local:backup:verify` valida o manifesto e o catálogo do arquivo;
`npm run db:local:backup:restore-check` restaura o dump mais recente em um banco
descartável local, verifica as tabelas públicas e remove esse banco ao terminar.
O procedimento e seus limites estão em
[`LOCAL_GEEF_DATABASE.md`](LOCAL_GEEF_DATABASE.md). Já
`npm run db:local:prepare`, `npm run db:local:reset` e `npm run
db:local:import` recriam o banco Docker e importam fixtures sintéticos. Esse
ciclo restaura dados de QA; não é um backup de produção nem um método para
recuperar dados reais.

## Configurações do módulo

Abra **Sistema da Biblioteca** no cabeçalho administrativo para ver as regras
ativas e chegar às ferramentas e orientações operacionais.

- [Regras de empréstimo](/admin/biblioteca/regras): prazo, renovações,
  elegibilidade de associação, multa e calendário explícito de fechamentos.
- [Relatórios](/admin/biblioteca/relatorios): métricas, filtros, CSV, impressão
  e definições pessoais salvas.
- [Inventário](/admin/biblioteca/inventarios): sessões e conferência do acervo.
- [Acervo digital](/admin/biblioteca/acervo-digital): PDFs privados ligados às obras, publicação pública por documento e download com autorização.

As configurações que alteram regras de circulação requerem `pode_biblioteca`;
backup e recuperação permanecem operações de infraestrutura fora do módulo.
Consulte [Calendário de fechamentos](BIBLIOTECA_CALENDARIO.md) para a regra de
prorrogação e os testes locais.

### Abas e definição de valores

As opções da Biblioteca ficam agrupadas em abas na tela de regras: Circulação,
Multas, Lembretes, Regras por associação e acervo e Calendário de fechamentos.
O Financeiro tem telas por módulo (Biblioteca e Livraria); na Biblioteca, as
abas separam multas e aquisições. Isso permite incluir novas decisões em sua
tela específica conforme a instituição definir suas regras.

Estar autenticado como administrador não concede, por si só, acesso de edição.
Cada gravação exige a permissão do módulo: `pode_biblioteca_operar` para regras
da Biblioteca e acesso ao Financeiro para classificações contábeis. Sem a
configuração institucional necessária, as integrações mostram estado pendente
e a operação dependente dela continua bloqueada. Nenhuma conta contábil ou
classificação contábil é escolhida automaticamente pelo sistema. Alguns campos
de circulação exibem padrões iniciais; o administrador deve confirmar ou
substituir esses valores antes de adotar a política institucional.
