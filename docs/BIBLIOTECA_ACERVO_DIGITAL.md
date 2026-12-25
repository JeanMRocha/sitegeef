# Acervo digital da Biblioteca GEEF

## Arquivos e privacidade

Perfis de consulta podem ver a lista e baixar anexos autorizados. Enviar
arquivos, publicar, mudar visibilidade ou excluir anexos exige
`pode_biblioteca_operar`; o painel oculta esses controles para o perfil de
consulta e as APIs validam a permissão no servidor.

Os endpoints de upload, publicação e remoção verificam `pode_biblioteca_operar`
diretamente, inclusive quando chamados sem usar a tela administrativa.

O bucket privado não permite leitura direta a perfis de consulta. Upload,
consulta direta de objetos e exclusão pelo Storage exigem operação da Biblioteca.
Downloads para público ou associados passam pela rota de autorização, que checa
publicação, vínculo por tipo e vigência antes de emitir um link assinado curto.

A paridade de acesso por tipo segue o comportamento documentado pelo SLiMS em [Add New Bibliography — File Attachments](https://slims.web.id/docs/user-guide/Modules/Bibliography/Add%20New%20Bibliography/): anexo público pode ser limitado a tipos de membros autenticados. No GEEF, o alcance usa exclusivamente os tipos e as vigências da associação própria da Biblioteca.

O acervo digital guarda vários anexos por obra no bucket privado `biblioteca-digital`. O limite é 50 MB por arquivo. São aceitos PDF, RTF, TXT, ODT, ODP, ODS, DOC, XLS, PPT, AVI, MPEG, MP4, MKV, WMV, JPG/JPEG, PNG, GIF, OGG, MP3, WMA e CSV. A API confere extensão, MIME e assinatura do formato; o banco registra tamanho, SHA-256, nome de arquivo, operador e estado de publicação.

Anexos são internos e não publicados por padrão. O bibliotecário pode escolher **Público** para acesso sem login ou **Tipos de associados** para exigir login e uma associação vigente da Biblioteca em um dos tipos selecionados. Nos dois casos, a opção **Publicado** precisa estar marcada para o documento aparecer no catálogo. A associação institucional do GEEF não substitui a associação específica da Biblioteca. Documentos internos ou ainda não publicados exigem permissão da Biblioteca. O endpoint de download confere a autorização e emite URL assinada válida por 60 segundos; links já emitidos podem funcionar até o vencimento. O bucket não oferece leitura pública direta.

O perfil Biblioteca pode alterar publicação, visibilidade e estado ativo, ou excluir o registro e o objeto do Storage. O perfil Livraria, Financeiro e usuários anônimos não podem inserir nem ler metadados internos. Documentos públicos publicados aparecem nos cartões de obra em `/biblioteca/livros`.

## Capas e miniaturas do catálogo

Os cartões do catálogo e os detalhes das obras usam o otimizador `next/image`
para gerar derivações sob demanda. A allowlist combina o validador
`getPublicBookCoverUrl` com `images.remotePatterns` do Next: `books.google.com`,
`books.googleusercontent.com`, `covers.openlibrary.org` e o caminho público de
Storage do Supabase configurado no ambiente. Outros hosts, protocolos HTTP e
objetos assinados permanecem recusados.

O cartão pede uma imagem de 160 × 220 px e o detalhe 360 × 500 px, com `sizes`
para telas menores. As derivações são guardadas pelo cache do Next e voltam a
ser geradas sob demanda; não há pasta manual de miniaturas para sincronizar ou
reconstruir. `tests/biblioteca-public-metadata.test.ts` verifica que as fontes
de capa liberadas pelo helper também estão configuradas no otimizador.

## Operação

1. Abra **Biblioteca → Acervo digital**.
2. Selecione uma obra, informe o título e o arquivo, e escolha acesso interno, público ou limitado aos tipos de associados selecionados.
3. Para anexos de associados, selecione ao menos um tipo ativo. O servidor recusa tipos inexistentes, inativos, repetidos ou não autorizados.
4. Marque **Publicado** para mostrar o anexo no catálogo para quem tiver acesso. Sem publicação, somente a equipe da Biblioteca pode baixá-lo.
5. Use **Baixar** para conferir acesso e **Salvar** para alterar o estado.
6. **Excluir arquivo** remove o objeto privado e o registro; a interface solicita confirmação.

## Auditoria de integridade do Storage

Em **Biblioteca → Acervo digital → Auditoria de arquivos no Storage**, operadores
podem identificar registros que apontam para objetos ausentes e objetos do bucket
`biblioteca-digital` sem registro correspondente. O relatório é paginado, não
mostra conteúdo nem emite links de download, e não remove nem altera dados. Cada
divergência deve ser revisada antes de qualquer correção manual; falhas de upload
ou exclusão não são reparadas automaticamente por esta tela. Quando o objeto
expõe `size` e `mimetype`, a auditoria também sinaliza diferenças em relação ao
tamanho e ao MIME gravados no catálogo.

Para divergências de tamanho ou MIME, **Corrigir metadados** sincroniza somente
esses dois campos do cadastro com `storage.objects.metadata`. A função do banco
confere autorização `pode_biblioteca_operar`, existência do objeto, tamanho entre
1 byte e 50 MB e MIME aceito pelo acervo. Ela não altera
nem substitui o arquivo e não tenta reparar referências ausentes ou órfãos. Cada
mudança grava valores anteriores/novos, caminho, operador e horário em uma tabela
sem escrita direta pelos perfis do app; **Histórico de reparos** exibe os eventos
em páginas de 25. Repetir a ação após a correção é idempotente e não duplica o
histórico.

Na lista de documentos, **Verificar SHA-256** baixa o objeto pelo canal interno
da equipe (nunca para o navegador) e compara o hash calculado com o registrado
no upload. A API verifica o tamanho informado pelo Storage antes do download e
recusa qualquer objeto acima de 50 MB. O resultado informa se hash e tamanho
conferem, mas não revela bytes nem link assinado; conteúdo diferente exige
reenvio autorizado do arquivo original. **Restaurar cópia original** permite ao
operador enviar esse arquivo quando o objeto está ausente ou divergente. A API
valida o formato cadastrado, o limite de 50 MB e a igualdade exata do SHA-256
antes de gravar. Ela cria um caminho novo, atualiza a referência somente se o
cadastro não mudou durante a operação e registra ator, caminho, hash, tamanho e
resultado no histórico. O objeto anterior permanece no bucket para revisão
manual; a restauração não faz limpeza automática. Se a auditoria ficar pendente
depois da atualização, o histórico conserva o evento `em_andamento` para
reconciliação.

`npm run db:local:test-digital-storage-integrity` cria as três divergências em
uma transação no Docker local, verifica o isolamento por perfil e reverte tudo
ao terminar.

Na auditoria do Storage, **Remover órfão** é uma ação manual e permanente.
Antes de chamar a API, a função do banco confirma a permissão de operação,
confirma que o objeto ainda existe e que nenhum documento passou a referenciá-lo,
e grava o evento `em_andamento`. A API remove somente o caminho selecionado,
confere o resultado no Storage e encerra a auditoria como `concluido` ou
`falhou`. A confirmação apresenta o caminho exato; nenhum objeto é removido em
lote ou por rotina automática. Se Storage e banco ficarem indisponíveis entre
as etapas, o histórico conserva o evento pendente para revisão.

`npm run db:local:test-digital-storage-orphan-cleanup` valida no Docker local o
bloqueio para perfil de leitura, a nova checagem de referência, a criação da
trilha e o estado final da remoção.

`npm run db:local:test-library-rbac` comprova que perfil de consulta não lê nem
grava objetos diretamente no bucket e que o perfil de operação conserva as
operações diretas usadas pelo fluxo administrativo de upload.

Se o objeto for removido e a exclusão do registro falhar, ele fica desativado e pode ser excluído novamente. Uma indisponibilidade do Storage também desativa o documento antes de solicitar nova tentativa.

Antes de excluir um documento digital, o sistema registra operador, caminho,
hash e tamanho em uma auditoria pendente. Depois atualiza o resultado conforme
a remoção do objeto e do cadastro. Falhas parciais preservam no histórico quais
partes foram removidas; o conteúdo do anexo não é copiado para a auditoria.

## Migration e QA

As migrations `20261221480000_biblioteca_acervo_digital.sql` e `20261222000000_biblioteca_anexos_multiformato.sql` criam a base e ampliam os MIME types permitidos no bucket privado. A migration `20261223320000_biblioteca_anexos_por_tipo_associacao.sql` acrescenta visibilidade por tipo e vínculo normalizado com tipos da Biblioteca. As migrations `20261224360000_biblioteca_auditar_storage_acervo_digital.sql` e `20261224370000_biblioteca_auditar_metadados_storage.sql` adicionam auditoria paginada de referências ausentes, objetos órfãos e divergências de tamanho/MIME. A migration `20261224380000_biblioteca_storage_somente_operacao.sql` restringe leitura e escrita direta dos objetos a operadores; o acesso público ou de associados continua passando pela rota de autorização e URL assinada. As migrations `20261224420000_biblioteca_reparar_metadados_storage.sql`, `20261224430000_biblioteca_historico_reparos_metadados_storage.sql`, `20261224440000_biblioteca_auditoria_restauracao_conteudo.sql`, `20261224450000_biblioteca_limpeza_orfaos_auditada.sql` e `20261224470000_biblioteca_auditoria_exclusao_anexo.sql` adicionam reparo manual de metadados, restauração de cópia original verificada, remoção manual auditada de órfãos, auditoria de exclusão de anexos e histórico paginado de manutenção. A migration `20261225010000_biblioteca_rate_limit_links_assinados.sql` cria a cota distribuída da rota de download. Nenhuma migration foi aplicada ao Supabase remoto. O replay e os testes SQL usam somente o Docker local.

## Cota de emissão de links assinados

A rota de download permite até 20 solicitações por cliente em uma janela de um
minuto, compartilhada entre réplicas do Next.js pela RPC PostgreSQL
`biblioteca_tomar_cota_url_assinada`. O cliente é identificado por
`x-real-ip`, pelo primeiro endereço de `x-forwarded-for` ou, como fallback,
pelo agente de usuário; somente o SHA-256 dessa chave é gravado e registros
inativos são removidos após 24 horas. Ao ultrapassar a cota, a rota responde
HTTP 429 com `Retry-After` e `Cache-Control: no-store`. Se o banco não puder
validar a cota, a rota falha fechada com HTTP 503 e não consulta nem assina o
documento. A tabela não é legível por `anon` nem `authenticated`; apenas
`service_role` pode chamar a RPC.
