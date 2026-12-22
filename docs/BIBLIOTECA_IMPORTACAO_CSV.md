# Importação CSV de bibliografia

## Formato aceito

Na tela **Biblioteca → Importar bibliografia CSV**, selecione um CSV UTF-8 com até 2 MB e 500 obras. O cabeçalho deve conter `titulo,autores,editora,isbn,assunto,sinopse,publico`; a ordem pode variar. Campos sem conteúdo ficam vazios. Aspas duplas escapadas e vírgulas dentro de campos são aceitas.

IDs exportados, tipo de material, coleção, idioma, série, identificadores alternativos e códigos de exemplares não são importados nesta etapa. `autores` é armazenado como texto de autoria principal, sem criar autoridades normalizadas.

## Prévia e gravação

Valide o arquivo para ver o total de linhas, quantas são novas e quantas já existem. A identidade usa ISBN normalizado quando presente; sem ISBN, usa título e autor em minúsculas. Linhas repetidas dentro do próprio arquivo são rejeitadas. A gravação só é liberada após uma prévia válida e cria obras novas; registros que já existiam no instante da gravação são ignorados, sem atualização dos metadados existentes. O banco repete a deduplicação dentro da transação para proteger contra importações concorrentes.

A operação é restrita ao perfil com acesso à Biblioteca. Falhas SQL revertem a chamada inteira. O resultado informa quantas obras foram criadas e quantas já existiam.

## Limites

A prévia é informativa e pode ficar desatualizada se outro operador editar o catálogo antes da gravação; a verificação transacional continua sendo a decisão final. A importação de exemplares e autoridades bibliográficas continua pendente. A migration `20261221450000_biblioteca_importar_catalogo_csv.sql` está preparada para validação local; não foi aplicada ao Supabase remoto.
