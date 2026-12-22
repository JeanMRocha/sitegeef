# Sistema da Biblioteca

## Busca e indexação

A busca pública consulta o banco pelo título, autor, editora, categoria e ISBN.
Índices trigram permitem pesquisa por trecho e são mantidos pelo PostgreSQL em
cada gravação; não há rotina manual de reindexação do catálogo. A aplicação
continua carregando e apresentando somente obras ativas. Uma falha na busca
retorna uma lista vazia e fica coberta pelo teste SQL local.

Não execute `REINDEX` como tarefa rotineira. Use manutenção de índice apenas
após diagnóstico de corrupção ou bloat pelo responsável técnico do banco.

## Backup e restauração

O GEEF não expõe backup de produção pela tela da Biblioteca. O banco é gerido
no projeto Supabase e a retenção/recuperação disponíveis devem ser verificadas
no painel do projeto, conforme o plano contratado. Antes de migrations em
produção, siga [INSTITUICAO_MIGRATION_RUNBOOK.md](INSTITUICAO_MIGRATION_RUNBOOK.md)
e faça uma cópia externa validada com `pg_dump` quando houver URL direta e
ferramentas disponíveis. Nunca grave URLs, senhas ou dumps de produção no Git.

Para desenvolvimento local, `npm run db:local:prepare`, `npm run
db:local:reset` e `npm run db:local:import` recriam o banco Docker e importam
fixtures sintéticos. Esse ciclo restaura dados de QA; não é um backup de
produção nem um método para recuperar dados reais.

## Configurações do módulo

Abra **Sistema da Biblioteca** no cabeçalho administrativo para ver as regras
ativas e chegar às ferramentas e orientações operacionais.

- [Regras de empréstimo](/admin/biblioteca/regras): prazo, renovações,
  elegibilidade de associação e multa.
- [Relatórios](/admin/biblioteca/relatorios): métricas, filtros, CSV, impressão
  e definições pessoais salvas.
- [Inventário](/admin/biblioteca/inventarios): sessões e conferência do acervo.
- [Acervo digital](/admin/biblioteca/acervo-digital): PDFs privados ligados às obras, publicação pública por documento e download com autorização.

As configurações que alteram regras de circulação requerem `pode_biblioteca`;
backup e recuperação permanecem operações de infraestrutura fora do módulo.
