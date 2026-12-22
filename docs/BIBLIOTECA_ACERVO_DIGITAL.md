# Acervo digital da Biblioteca GEEF

## Arquivos e privacidade

O acervo digital guarda PDFs no bucket privado `biblioteca-digital`, associados a uma obra do catálogo compartilhado. O limite é 50 MB por arquivo. A API confere MIME, extensão e assinatura `%PDF-`; o banco registra tamanho, SHA-256, nome de arquivo, operador e estado de publicação.

PDFs são internos e não publicados por padrão. O bibliotecário pode escolher **Público** e marcar **Publicado** para exibir o documento no catálogo público. Documentos internos ou ainda não publicados exigem permissão da Biblioteca. O endpoint de download confere a autorização e emite URL assinada válida por 60 segundos; links já emitidos podem funcionar até o vencimento. O bucket não oferece leitura pública direta.

O perfil Biblioteca pode alterar publicação, visibilidade e estado ativo, ou excluir o registro e o objeto do Storage. O perfil Livraria, Financeiro e usuários anônimos não podem inserir nem ler metadados internos. Documentos públicos publicados aparecem nos cartões de obra em `/biblioteca/livros`.

## Operação

1. Abra **Biblioteca → Acervo digital**.
2. Selecione uma obra, informe título e PDF e escolha se o documento será interno ou público.
3. Marque **Publicado** somente quando o arquivo puder ser baixado pelo catálogo público.
4. Use **Baixar** para conferir acesso e **Salvar** para alterar o estado.
5. **Excluir PDF** remove o objeto privado e o registro; a interface solicita confirmação.

Se o objeto for removido e a exclusão do registro falhar, ele fica desativado e pode ser excluído novamente. Uma indisponibilidade do Storage também desativa o documento antes de solicitar nova tentativa.

## Migration e QA

A migration `20261221480000_biblioteca_acervo_digital.sql` cria bucket privado, tabela e políticas RLS. Ela está `prepared_local`; não foi aplicada ao Supabase remoto. Execute o replay Docker e a suíte SQL RLS antes de alterar o manifesto para outro estado.
