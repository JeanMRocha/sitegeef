# Importação CSV de bibliografia

## Formato aceito

Na tela **Biblioteca → Importar bibliografia CSV**, selecione um CSV UTF-8 com até 2 MB e 500 obras. O cabeçalho deve conter `titulo,autores,editora,isbn,assunto,sinopse,publico`; a ordem pode variar. Campos sem conteúdo ficam vazios. Aspas duplas escapadas e vírgulas dentro de campos são aceitas.

IDs exportados e códigos de exemplares são ignorados nesta etapa; exemplares têm fluxo próprio. Os campos tipo de material, coleção, idioma, série, edição, ano de publicação, descrição física, local de publicação, classificação, número de chamada e identificadores alternativos são importados. `autores` aceita o formato de exportação `papel: Nome | papel: Nome`, cria ou reutiliza autoridades normalizadas e mantém cada papel e ordem. Uma célula com nome simples é tratada como autor principal. O ano deve ser inteiro entre 1000 e 2200, a edição aceita até 80 caracteres, a descrição física até 240, o local de publicação até 160, a classificação até 80 e o número de chamada até 120. A coluna opcional `campos_personalizados` contém um objeto JSON cujas chaves são nomes de campos ativos desta Biblioteca e cujos valores são strings. A exportação inclui campos ativos, inclusive internos, por ser restrita a operadores autorizados. Na importação, nomes ignoram diferenças entre maiúsculas/minúsculas e espaços externos; campos personalizados desconhecidos ou inativos rejeitam a transação.

## Prévia e gravação

Valide o arquivo para ver o total de linhas, quantas são novas e quantas já existem. A identidade usa ISBN normalizado quando presente; sem ISBN, usa título e autor em minúsculas. Linhas repetidas dentro do próprio arquivo são rejeitadas. A gravação só é liberada após uma prévia válida e cria obras novas; registros que já existiam no instante da gravação são ignorados, sem atualização dos metadados existentes. O banco repete a deduplicação dentro da transação para proteger contra importações concorrentes.

A operação é restrita ao perfil com acesso à Biblioteca. A gravação usa a sessão autenticada e a RPC verifica o papel no banco. Falhas SQL revertem a chamada inteira. Se um identificador alternativo pertencer a outra obra, toda a importação é rejeitada para evitar associação ambígua. Campos personalizados são aplicados apenas a obras criadas pela importação; obras existentes são ignoradas sem alteração de metadados nem valores. O resultado informa quantas obras foram criadas e quantas já existiam.

## Limites

A prévia é informativa e pode ficar desatualizada se outro operador editar o catálogo antes da gravação; a verificação transacional continua sendo a decisão final.

## Importação de exemplares

Use **Biblioteca → Importar exemplares CSV** com o CSV exportado pelo GEEF. O `obra_id` local é ignorado; a obra precisa existir e é identificada por ISBN ou pelo par título/autor. Código de exemplar já cadastrado é ignorado sem alteração de situação, conservação, localização ou origem.

São aceitas as situações `disponivel`, `danificado` e `perdido`. `emprestado` e `reservado` são rejeitados porque o arquivo não inclui os vínculos de pessoa, empréstimo ou reserva; reconstitua esses estados pelos fluxos de circulação. A prévia sinaliza obras ausentes e bloqueia a gravação até que sejam cadastradas. A localização é sincronizada com as autoridades da Biblioteca.

IDs locais, capa, autoridades além de autor/editor/assunto/tipo/coleção/idioma/série/local de publicação e códigos de exemplares ainda não são importados. As migrations `20261221450000_biblioteca_importar_catalogo_csv.sql`, `20261221460000_biblioteca_importar_exemplares_csv.sql`, `20261221470000_biblioteca_importar_autoridades_csv.sql`, `20261223030000_biblioteca_csv_campos_personalizados.sql`, `20261223050000_biblioteca_csv_dados_editoriais.sql` e `20261223070000_biblioteca_csv_local_publicacao.sql` estão preparadas para validação local; não foram aplicadas ao Supabase remoto.
