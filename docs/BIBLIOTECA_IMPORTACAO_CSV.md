# Importação CSV de bibliografia

## Formato aceito

Na tela **Biblioteca → Importar bibliografia CSV**, selecione um CSV UTF-8 com até 2 MB e 500 obras. O cabeçalho deve conter `titulo,autores,editora,isbn,assunto,sinopse,publico`; a ordem pode variar. Campos sem conteúdo ficam vazios. Aspas duplas escapadas e vírgulas dentro de campos são aceitas.

IDs exportados, tipo de material, coleção, idioma, série, identificadores alternativos e códigos de exemplares não são importados nesta etapa. `autores` é armazenado como texto de autoria principal, sem criar autoridades normalizadas.

## Prévia e gravação

Valide o arquivo para ver o total de linhas, quantas são novas e quantas já existem. A identidade usa ISBN normalizado quando presente; sem ISBN, usa título e autor em minúsculas. Linhas repetidas dentro do próprio arquivo são rejeitadas. A gravação só é liberada após uma prévia válida e cria obras novas; registros que já existiam no instante da gravação são ignorados, sem atualização dos metadados existentes. O banco repete a deduplicação dentro da transação para proteger contra importações concorrentes.

A operação é restrita ao perfil com acesso à Biblioteca. Falhas SQL revertem a chamada inteira. O resultado informa quantas obras foram criadas e quantas já existiam.

## Limites

A prévia é informativa e pode ficar desatualizada se outro operador editar o catálogo antes da gravação; a verificação transacional continua sendo a decisão final.

## Importação de exemplares

Use **Biblioteca → Importar exemplares CSV** com o CSV exportado pelo GEEF. O `obra_id` local é ignorado; a obra precisa existir e é identificada por ISBN ou pelo par título/autor. Código de exemplar já cadastrado é ignorado sem alteração de situação, conservação, localização ou origem.

São aceitas as situações `disponivel`, `danificado` e `perdido`. `emprestado` e `reservado` são rejeitados porque o arquivo não inclui os vínculos de pessoa, empréstimo ou reserva; reconstitua esses estados pelos fluxos de circulação. A prévia sinaliza obras ausentes e bloqueia a gravação até que sejam cadastradas. A localização é sincronizada com as autoridades da Biblioteca.

IDs locais e autoridades adicionais ainda não são importados. As migrations `20261221450000_biblioteca_importar_catalogo_csv.sql` e `20261221460000_biblioteca_importar_exemplares_csv.sql` estão preparadas para validação local; não foram aplicadas ao Supabase remoto.
