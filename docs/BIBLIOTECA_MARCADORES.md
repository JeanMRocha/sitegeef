# Marcadores bibliográficos

Marcadores classificam ou destacam uma obra no catálogo, com o equivalente
funcional do campo **Label** do SLiMS. A Biblioteca mantém os marcadores em
**Administração → Biblioteca → Cadastros do catálogo** e os associa a cada obra
em **Editar obra → Marcadores**. Um marcador tem nome, URL pública opcional e
estado ativo/inativo; a mesma autoridade pode ser usada em várias obras.

Marcadores ativos associados a obras ativas aparecem no OPAC. Links externos
aceitam somente HTTP e HTTPS, são abertos em nova aba e recebem `rel=noreferrer`.
Desativar um marcador preserva os vínculos existentes e o marcador pode ser
reativado. Ao salvar uma obra, vínculos são substituídos numa única RPC; o banco
valida autorização, limite de 50 itens e estado dos marcadores. Um vínculo já
existente pode ser preservado mesmo após a desativação, mas não pode ser criado
para um marcador inativo.

RLS permite leitura pública de marcadores ativos ligados a obras ativas. Perfis
internos de outros módulos podem consultar os marcadores ativos, mas somente a
Biblioteca pode criar, desativar ou vincular. URLs sem esquema HTTPS/HTTP,
JavaScript e outros protocolos são recusados tanto na ação quanto pelo banco.

## Validação local

A migration `20261223010000_catalogo_marcadores.sql` está marcada
`prepared_local`. Ela não foi aplicada ao projeto Supabase remoto. Verifique-a
com replay do banco local e os testes SQL de RLS. A suíte cobre leitura pública,
criação/atribuição pela Biblioteca, bloqueio da Livraria e remoção transacional
de vínculos.

No navegador local, o fixture Bibliotecário criou um marcador com URL, vinculou-o
a uma obra sintética e confirmou sua exibição no OPAC. O link resultou em
`https://example.org/geef-qa-marker` com `rel=noreferrer`; não houve erros de
página. O marcador e o vínculo de QA foram removidos do banco Docker ao final.
`npm run type-check`, `npm test` (233 testes) e `npm run db:local:test-rls`
passaram. O replay aplicou 91 migrations, incluindo esta migration; o manifesto
continua `prepared_local`. O build de produção não foi executado porque os
servidores públicos locais nas portas 3500/3501 estavam ativos e compartilham
artefatos Next com o build.

## Referência de paridade

A documentação oficial do SLiMS descreve marcadores definidos no Master File,
vinculados ao registro bibliográfico, com URL opcional. O GEEF mantém a
referência em [Add New Bibliography](https://slims.web.id/docs/user-guide/Modules/Bibliography/Add%20New%20Bibliography/).
