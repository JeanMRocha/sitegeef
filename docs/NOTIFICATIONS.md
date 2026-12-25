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
- A Biblioteca gera lembretes idempotentes de vencimento próximo, atraso e
  vencimento de associação pelo RPC `biblioteca_gerar_lembretes_email`, chamado
  pelo dispatcher. A geração vem desativada por padrão e é configurada em
  Administração → Biblioteca → Regras de empréstimo.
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

## Lembretes de Biblioteca

Em **Administração → Biblioteca → Regras de empréstimo**, um usuário com
permissão de operação pode ativar lembretes e definir a antecedência entre 0 e
30 dias para devoluções e entre 0 e 90 dias para associações. O valor 0 inclui
somente itens que vencem hoje. Empréstimos vencidos geram um único aviso por
empréstimo. A execução do workflow pode enfileirar e enviar os avisos nos cinco
minutos seguintes.

Em cada execução, o dispatcher também encerra as associações cujo último dia
inclusivo já passou. A mudança cria o evento normal de auditoria da associação
e execuções seguintes não repetem a transição. Associações suspensas e
associações sem data final ficam inalteradas.

O RPC de geração só pode ser executado com service role. Ele exige autorização
de notificação, pessoa ativa e endereço de e-mail válido. A fila é idempotente;
desativar o recurso, retirar a autorização ou renovar o empréstimo cancela
lembretes que ainda estejam pendentes. O dispatcher reivindica cada envio de
forma condicional para reduzir duplicações em execuções concorrentes.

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
- A geração da Biblioteca verifica `pessoas.autoriza_notificacao` e e-mail
  válido. O dispatcher revalida o consentimento antes de enviar um e-mail da
  Biblioteca e cancela mensagens pendentes se a autorização for retirada.
- A fila usa `processando` como claim compare-and-swap para evitar que dois
  dispatchers enviem a mesma notificação. Claims abandonados por mais de 15
  minutos voltam a pendente. Ainda pode haver duplicação se o provedor aceitar
  uma mensagem e o processo cair antes de gravar o sucesso.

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
npm run db:local:test-reminders
npm run db:local:test-association-expiry
npm run type-check
npx --yes deno check supabase/functions/send-pending-notifications/index.ts
```

O teste SQL usa transaction/rollback e cobre configuração desativada, janela de
antecedência, empréstimo atrasado, associação, idempotência, consentimento,
cancelamento após renovação e negação a usuários autenticados. Vitest cobre
escaping HTML, assunto sem CRLF, CTA interno e bloqueio de URL externa
perigosa. O runtime Deno da Edge Function também deve passar pelo comando de
check acima. Esses testes não enviam e-mail real nem provam entrega no Resend
remoto.

Para testar a função localmente, use Supabase Functions com um arquivo de
segredos local fora do Git e configure os dois valores necessários. Não use
segredos de produção no fixture de QA.

## Lacunas conhecidas

- Não existe inbox do leitor com lista, leitura ou remoção de notificações.
- A entrega automática da Biblioteca depende de `lembretes_email_ativos`, do
  workflow agendado, da secret obrigatória e da configuração do Resend.
- Não há teste de ponta a ponta com o Resend remoto nem confirmação do domínio
  remetente nesta etapa.
