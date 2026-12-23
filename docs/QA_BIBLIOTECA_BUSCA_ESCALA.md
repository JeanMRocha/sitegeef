# Benchmark local da busca OPAC

O script mede a busca SQL `biblioteca_buscar_catalogo_avancada` e as relações
CQL `adj` e `all/windowSize` com 20.000 obras sintéticas. Cada uma das três
consultas raras tem 25 amostras após aquecimento. Os registros são inseridos em
uma transação local e revertidos ao final. O teste não usa o projeto Supabase
remoto nem altera a migration.

```powershell
npm run db:local:benchmark-opac
```

O relatório mostra mediana e p95 por consulta. Ele é uma referência de escala
sintética para comparar alterações de índice e busca; não comprova a latência
do acervo real, cuja quantidade e distribuição devem ser medidas antes de
definir um limite de produção. O comando também confirma que cada consulta
encontra exatamente o único registro marcado.

## Evidência local

Em 23/12/2026, o benchmark de 25 consultas mediu mediana de **931,33 ms** e p95
de **958,88 ms** antes da refatoração de candidatos. Após a refatoração, com o
mesmo seed, termo e número de consultas, mediu mediana de **56,82 ms** e p95 de
**64,73 ms** no PostgreSQL Docker local. A alteração passou pelo teste SQL
completo do módulo e manteve um único resultado para cada consulta sintética.

Uma execução exploratória anterior de cinco consultas mediu média de 294,53
ms; a amostra curta tinha maior variação. A máquina local, cache e versões do
banco fazem parte desses resultados, então eles não são SLA nem medição de
produção. Execute novamente o comando após mudanças e antes de avaliar o acervo
real.

## CQL no volume sintético

Em 23/12/2026, uma execução expandida do benchmark mediu CQL no mesmo volume:
`biblioteca_buscar_catalogo_avancada` ficou em mediana **65,74 ms** e p95
**70,35 ms**; CQL `adj`, em **64,78 ms** e **72,97 ms**; `all/windowSize`, em
**62,41 ms** e **72,16 ms**. Foram 25 amostras por consulta e um resultado em
cada amostra. O rollback concluiu e a conferência posterior encontrou zero
linhas do sentinel.
