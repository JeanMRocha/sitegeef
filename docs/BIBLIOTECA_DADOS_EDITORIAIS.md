# Dados editoriais do catálogo

O cadastro bibliográfico da Biblioteca GEEF mantém edição, ano de publicação e
descrição física além de título, autoria, editora, ISBN, assunto, idioma, série,
tipo, coleção e local de publicação. Esses campos adaptam dados presentes na
Bibliography do SLiMS 9 Bulian sem duplicar tabelas de obra compartilhadas com
a Livraria.

Classificação e número de chamada seguem no mesmo registro. O sistema não
impõe um padrão universal: a Biblioteca pode usar DDC, CDU ou regra local.

## Operação

Ao criar ou editar uma obra, informe a edição (até 80 caracteres), o ano (entre
1000 e 2200), uma descrição física (até 240 caracteres), local de publicação,
classificação (até 80) e número de chamada (até 120). Exemplos: `2ª edição`,
`1984`, `256 páginas; 21 cm`, `133.9` e `K18 e.2`. Os dados são opcionais. A validação é
repetida na RPC protegida por `pode_biblioteca`; um trigger também bloqueia
escritas diretas de perfis de Livraria nessas colunas.

Os dados ficam no registro compartilhado `catalogo_livros`, aparecem na ficha
pública do OPAC quando preenchidos e são incluídos na exportação bibliográfica
CSV. A importação aceita os mesmos dados editoriais. Obras que já
existem são ignoradas; no caso de um registro de catálogo ainda sem uma obra da
Biblioteca, os valores editoriais enviados só preenchem campos vazios.

## Validação e implantação

As migrations `20261223040000_catalogo_dados_editoriais.sql`,
`20261223050000_biblioteca_csv_dados_editoriais.sql`,
`20261223060000_catalogo_locais_publicacao.sql` e
`20261223070000_biblioteca_csv_local_publicacao.sql`,
`20261223080000_catalogo_classificacao_chamada.sql` e
`20261223090000_biblioteca_csv_classificacao_chamada.sql` estão marcadas
`prepared_local`. O teste SQL local verifica leitura pública, gravação
autorizada, rejeição atômica de ano fora do intervalo, inclusão CSV sem
sobrescrita, sincronização da autoridade de local de publicação e bloqueio do
perfil da Livraria tanto na RPC quanto numa tentativa de escrita direta. As
migrations ainda não foram aplicadas ao Supabase remoto.

## Referência SLiMS

O schema oficial declara `edition` e `content_ownpage` na tabela `biblio`, e o
formulário de Bibliography inclui edição e descrição física. Veja o [schema de
instalação](https://github.com/slims/slims9_bulian/blob/master/install/tables.php)
e o [formulário oficial](https://github.com/slims/slims9_bulian/blob/master/admin/modules/bibliography/index.php).
