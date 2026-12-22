# Acervo digital da Biblioteca GEEF

## Arquivos e privacidade

O acervo digital guarda vários anexos por obra no bucket privado `biblioteca-digital`. O limite é 50 MB por arquivo. São aceitos PDF, RTF, TXT, ODT, ODP, ODS, DOC, XLS, PPT, AVI, MPEG, MP4, MKV, WMV, JPG/JPEG, PNG, GIF, OGG, MP3, WMA e CSV. A API confere extensão, MIME e assinatura do formato; o banco registra tamanho, SHA-256, nome de arquivo, operador e estado de publicação.

Anexos são internos e não publicados por padrão. O bibliotecário pode escolher **Público** e marcar **Publicado** para exibir o arquivo no catálogo público. Documentos internos ou ainda não publicados exigem permissão da Biblioteca. O endpoint de download confere a autorização e emite URL assinada válida por 60 segundos; links já emitidos podem funcionar até o vencimento. O bucket não oferece leitura pública direta.

O perfil Biblioteca pode alterar publicação, visibilidade e estado ativo, ou excluir o registro e o objeto do Storage. O perfil Livraria, Financeiro e usuários anônimos não podem inserir nem ler metadados internos. Documentos públicos publicados aparecem nos cartões de obra em `/biblioteca/livros`.

## Operação

1. Abra **Biblioteca → Acervo digital**.
2. Selecione uma obra, informe título e PDF e escolha se o documento será interno ou público.
3. Marque **Publicado** somente quando o arquivo puder ser baixado pelo catálogo público.
4. Use **Baixar** para conferir acesso e **Salvar** para alterar o estado.
5. **Excluir arquivo** remove o objeto privado e o registro; a interface solicita confirmação.

Se o objeto for removido e a exclusão do registro falhar, ele fica desativado e pode ser excluído novamente. Uma indisponibilidade do Storage também desativa o documento antes de solicitar nova tentativa.

## Migration e QA

As migrations `20261221480000_biblioteca_acervo_digital.sql` e `20261222000000_biblioteca_anexos_multiformato.sql` criam a base e ampliam os MIME types permitidos no bucket privado. Ambas estão `prepared_local`; não foram aplicadas ao Supabase remoto. Execute o replay Docker e a suíte SQL RLS antes de alterar o manifesto para outro estado.
