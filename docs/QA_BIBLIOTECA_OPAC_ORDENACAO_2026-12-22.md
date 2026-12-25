# QA local — ordenação do OPAC — 2026-12-22

## Escopo

Verificar a seleção de ordenação por título e a paginação descendente no
catálogo público. Este registro cobre somente o runtime local e os dados
sintéticos do banco Docker GEEF.

## Evidências

- `npx vitest run tests/biblioteca-public-sort.test.ts`: 3 testes aprovados
  para mapeamento dos blocos A–Z/Z–A e inversão dos IDs sem mutar a entrada.
- `npm test`: 54 arquivos e 367 testes aprovados.
- `npm run type-check`: aprovado.
- `npx eslint app/biblioteca/livros/page.tsx
  lib/biblioteca/public-biblioteca.ts tests/biblioteca-public-sort.test.ts`:
  nenhum erro; seis avisos `no-explicit-any` já existentes nessas áreas.
- Navegador Playwright em `http://127.0.0.1:3519/biblioteca/livros?ordem=titulo_desc`:
  HTTP 200, título `Livros`, seleção `titulo_desc`, títulos descendentes no
  fixture e nenhum erro de página. O link da página seguinte preservou
  `ordem=titulo_desc`.
- O servidor temporário foi iniciado por `npm run dev:local:qa -- --port 3519`
  e encerrado após a verificação. O servidor que já atendia `localhost:3500`
  não foi interrompido.

## Limites

Esta validação não acessou nem alterou o Supabase remoto e não prova uma
implantação em produção. O catálogo foi verificado com dados QA locais.
