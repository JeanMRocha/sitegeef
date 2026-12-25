# QA — Visibilidade e destaque do OPAC

## Escopo

A migration `20261224190000_biblioteca_opac_visibilidade_destaque.sql` separa
publicação pública e destaque de `ativo`, que continua representando o estado
administrativo compartilhado com a Livraria. Obras ocultas não aparecem na
busca, lista paginada nem detalhe público; obras visíveis podem ser escolhidas
para uma seção opcional de destaques na página inicial. OAI-PMH e intercâmbio
P2P continuam consultando os registros ativos sem aplicar o filtro visual do
OPAC.

## Validação de banco

Com o Docker local da Biblioteca preparado e iniciado:

```powershell
npm run db:local:prepare
npx supabase migration up --local --workdir .local-geef
npm run db:local:test-opac-visibility
```

O teste cria somente dados temporários dentro de uma transação com rollback e
confirma a publicação pública, total da paginação, bloqueio da Livraria e
permissão RBAC para operar os controles.

## Fluxo visual

1. Acesse **Administração → Biblioteca → Editar obra** com a conta sintética
   `fixture-biblioteca@geef.local`.
2. Na seção **Exibição pública**, altere visibilidade e destaque. Ocultar a obra
   remove automaticamente o destaque.
3. Na listagem administrativa, filtre por visíveis/ocultas e em destaque/sem
   destaque; avance páginas e confirme que os filtros são preservados.
4. Em `/biblioteca/livros`, confirme que obras ocultas não aparecem nem entram
   na contagem nem no feed `/api/biblioteca/rss`. Tente abrir diretamente
   `/biblioteca/livros/<id>` e confirme resposta de não encontrado. OAI-PMH
   continua incluindo a ficha ativa para coleta de metadados.
5. Destaque uma obra visível e abra `/`; a seção **Livros em destaque** aparece.
   Remova o destaque e confirme que a seção some quando não houver outras obras
   destacadas.
6. Teste com a conta `fixture-livraria@geef.local`: ela pode consultar seus
   dados da Livraria, mas não pode editar os controles de publicação da
   Biblioteca.

## Limites da evidência

O teste SQL prova regras da migration no banco local. A página inicial depende
de consulta service-role no servidor e não concede leitura pública direta ao
catálogo ou aos exemplares. Esta validação não prova implantação no Supabase
remoto nem publicação em produção.

## Evidência local desta etapa

- `npm run db:local:test-opac-visibility`: aprovado no container Docker local;
  teste transacional e rollback confirmaram filtro público, total, alteração
  autorizada e negação à Livraria/anônimo.
- `npm run qa:local:library-module`: smoke de navegador aprovado com 42 grupos,
  incluindo consulta pública, 404 da ficha oculta, destaque na home e alteração
  administrativa autorizada; também verificou 46 páginas administrativas e 15
  handlers de API contra sessão anônima.
- `npm run test -- tests/biblioteca-rss-route.test.ts
  tests/biblioteca-oai-pmh-route.test.ts tests/biblioteca-public-sort.test.ts
  tests/biblioteca-public-metadata.test.ts
  tests/biblioteca-public-copy-count.test.ts tests/biblioteca-slims-p2p.test.ts
  tests/biblioteca-oai-pmh.test.ts`: 25 testes aprovados.
- `npm run type-check`: aprovado.
