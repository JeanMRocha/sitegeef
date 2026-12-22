# Dados editoriais do catálogo

O cadastro bibliográfico da Biblioteca GEEF mantém edição, ano de publicação e
descrição física além de título, autoria, editora, ISBN, assunto, idioma, série,
tipo e coleção. Esses campos adaptam dados presentes na Bibliography do SLiMS
9 Bulian sem duplicar tabelas de obra compartilhadas com a Livraria.

## Operação

Ao criar ou editar uma obra, informe a edição (até 80 caracteres), o ano (entre
1000 e 2200) e uma descrição física (até 240 caracteres). Exemplos: `2ª edição`,
`1984` e `256 páginas; 21 cm`. Os três valores são opcionais. A validação é
repetida na RPC protegida por `pode_biblioteca`; um trigger também bloqueia
escritas diretas de perfis de Livraria nessas colunas.

Os dados ficam no registro compartilhado `catalogo_livros`, aparecem na ficha
pública do OPAC quando preenchidos e são incluídos na exportação bibliográfica
CSV. A coluna opcional de importação aceita os mesmos três campos. Obras que já
existem são ignoradas; no caso de um registro de catálogo ainda sem uma obra da
Biblioteca, os valores editoriais enviados só preenchem campos vazios.

## Validação e implantação

As migrations `20261223040000_catalogo_dados_editoriais.sql` e
`20261223050000_biblioteca_csv_dados_editoriais.sql` estão marcadas
`prepared_local`. O teste SQL local verifica leitura pública, gravação
autorizada, rejeição atômica de ano fora do intervalo, inclusão CSV sem
sobrescrita e bloqueio do perfil da Livraria tanto na RPC quanto numa tentativa
de escrita direta. As migrations ainda não foram aplicadas ao Supabase remoto.

## Referência SLiMS

O schema oficial declara `edition` e `content_ownpage` na tabela `biblio`, e o
formulário de Bibliography inclui edição e descrição física. Veja o [schema de
instalação](https://github.com/slims/slims9_bulian/blob/master/install/tables.php)
e o [formulário oficial](https://github.com/slims/slims9_bulian/blob/master/admin/modules/bibliography/index.php).
