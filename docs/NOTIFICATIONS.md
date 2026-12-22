# Notificações do GEEF

## Estado implementado

O repositório contém três peças distintas:

- `lib/notificacoes/create-notification.ts` cria registros pendentes em
  `public.notificacoes` usando a sessão Supabase da requisição. A tabela tem
  `pessoa_id`, canal, origem e estado de entrega.
- `supabase/functions/send-pending-notifications` busca até 50 notificações
  pendentes com canal `email`, envia por Resend e registra sucesso ou falha.
  `.github/workflows/notifications-dispatch.yml` solicita esse processamento a
  cada cinco minutos.
- `lib/notificacoes/email-service.ts` envia mensagens transacionais diretamente
  por Resend; hoje é chamado pelo fluxo administrativo de solicitações LGPD.

Não há rotas implementadas para `/admin/notificacoes`, para marcar ou apagar
notificações, nem endpoint `/api/notificacoes/enviar`. O fluxo de WhatsApp também
não está implementado. Não trate exemplos antigos dessas rotas como prova de
funcionalidade.

## Configuração do dispatcher

Configure `RESEND_API_KEY` e `NOTIFICATION_FUNCTION_SECRET` nas secrets do
projeto Supabase. Configure também `NOTIFICATION_FUNCTION_SECRET` nos GitHub
Actions secrets. A chave deve ser criada fora do repositório e nunca colocada
em `.env`, logs ou documentação.

A função está com `verify_jwt = false` em `supabase/config.toml` porque o
workflow usa um token de serviço próprio no cabeçalho `Authorization`. O handler
exige `NOTIFICATION_FUNCTION_SECRET`: sem a secret responde HTTP 503; com token
ausente ou incorreto responde HTTP 401. O workflow também falha antes da chamada
quando a secret não está configurada.

Para publicar a configuração e a função, use o procedimento autorizado de
release do projeto. A configuração local não prova que a função remota já foi
atualizada.

## Segurança dos e-mails

- Título, nome, mensagem e origem são escapados antes de entrarem no HTML.
- Caracteres de controle e quebras de linha são removidos do assunto.
- O serviço da aplicação só inclui um CTA quando o destino é um caminho interno
  iniciado por `/`; URLs `//`, esquemas como `javascript:` e barras invertidas
  são rejeitados.
- O dispatcher e o serviço da aplicação usam os helpers compartilhados em
  `supabase/functions/_shared/email-format.ts`.
- O dispatcher usa service role apenas no backend para processar a fila. Não
  exponha essa chave a páginas ou clientes do navegador.
- Produtores que enviam lembretes de pessoas devem consultar
  `pessoas.autoriza_notificacao` antes de enfileirar o e-mail. O dispatcher não
  reavalia essa preferência por registro; notificações operacionais com outra
  base de comunicação podem ter regras distintas.

## Criar uma notificação pendente

A função `criarNotificacao` aceita `pessoa_id`, título, mensagem, tipo, canal e
módulo de origem. Ela insere uma notificação `pendente`; o processamento de
mensagens por e-mail é assíncrono. Antes de reutilizá-la num fluxo novo, confira
a permissão do chamador e a RLS efetivamente aplicada à tabela no ambiente alvo.
A existência do helper não demonstra que haja uma caixa de entrada privada
implementada.

## Verificação local

```powershell
npx vitest run tests/email-service.test.ts
npm run type-check
```

Os testes cobrem escaping HTML, assunto sem CRLF, CTA interno e bloqueio de URL
externa perigosa. Eles não enviam e-mail real nem provam a autenticação, o
agendamento ou a entrega no Resend remoto. O runtime Deno precisa ser validado
com `deno check` quando estiver instalado no ambiente local.

Para testar a função localmente, use Supabase Functions com um arquivo de
segredos local fora do Git e configure os dois valores necessários. Não use
segredos de produção no fixture de QA.

## Lacunas conhecidas

- Não existe inbox do leitor com lista, leitura ou remoção de notificações.
- Não existe geração automática de lembretes da Biblioteca para empréstimos ou
  vencimento de associação.
- A preferência `autoriza_notificacao` ainda não é revalidada pelo dispatcher;
  cada produtor de e-mail deve filtrá-la antes de criar a fila.
- Não há proteção transacional contra dois dispatchers concorrentes que peguem
  a mesma notificação pendente.
- O envio remoto, o domínio remetente e a secret de produção não foram
  verificados nesta etapa.
