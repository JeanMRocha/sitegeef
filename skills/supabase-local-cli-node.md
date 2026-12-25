# CLI Supabase local em scripts Node do GEEF

## Objetivo

Usar a instalação npm do Supabase CLI em scripts de QA Node nos ambientes
Windows, Linux e macOS sem depender de caminho interno inexistente do executável
e sem imprimir tokens retornados no modo `-o env`.

## Quando usar

- Um script Node precisa consultar `supabase status --workdir .local-geef`.
- Um teste concorrente precisa abrir conexões PostgreSQL ao banco local.
- Um smoke local precisa garantir que o host do banco seja localhost.

## Padrão

Execute o shim JavaScript empacotado usando o Node atual:

```js
spawnSync(
  process.execPath,
  [
    path.resolve("node_modules/supabase/dist/supabase.js"),
    "status",
    "--workdir",
    ".local-geef",
    "-o",
    "env",
  ],
  { encoding: "utf8", windowsHide: true },
);
```

Centralize a leitura e validação em `scripts/supabase-local-database-url.mjs`.
Parseie somente `DB_URL`, valide `127.0.0.1`, `localhost` ou `::1` e devolva a
string ao chamador. Não escreva stdout/env completo, pois ele inclui chaves
locais de desenvolvimento.

## Evitar

- Não use `node_modules/supabase/bin/supabase.exe`: esse caminho não existe na
  instalação atual do pacote e os scripts falham mesmo com o Docker saudável.
- Não assuma que `spawnSync("npx", ...)` funciona diretamente no Windows; o
  shim Node evita depender do shell e mantém o comportamento multiplataforma.
- Não remova a checagem do host local. Os testes não podem redirecionar conexão
  concorrente para um banco remoto.
- Não imprima o resultado integral de `-o env` em logs ou terminal.

## Validação

`npm run qa:local:library-suite` exercita os scripts compartilhados para
concorrência, sequenciamento de códigos e relatório volumoso. Em
2026-12-23, a suíte local completa aprovou 33 comandos.
