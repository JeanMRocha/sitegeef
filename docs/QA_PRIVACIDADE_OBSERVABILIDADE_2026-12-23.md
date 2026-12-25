# Auditoria local — privacidade da observabilidade

**Data:** 23/12/2026  
**Tipo:** inspeção de código e migrations; nenhum evento ou dado real foi lido.

## Fluxo encontrado

`components/error-capture.tsx` envia mensagem e stack do erro, nome, digest,
URL completa e caminho para `POST /api/ops-events`. A rota aceita também um
objeto `payload` arbitrário dentro do limite geral do corpo e acrescenta
`x-forwarded-for` e `user-agent`. O repositório grava esses campos com
`service_role` em `ops_events`; a tabela não concede acesso direto a anon ou
authenticated e tem policy para `service_role`.

O endpoint limita a 20 requisições por minuto por chave em memória de cada
processo. Isso não coordena réplicas. A rota limita texto bruto por
`rawBody.length` e mensagem a 500 caracteres, mas não reduz a profundidade nem
as chaves do objeto `payload`.

## Retenção encontrada

A migration `20260518_lgpd_retention_policy.sql` documenta 180 dias e define
`cleanup_lgpd_retention()`, que exclui eventos antigos. A busca no checkout por
chamadas à função não encontrou agendamento nem dispatcher para executá-la.
Isso prova apenas o estado versionado local, não o estado de agendamento do
Supabase remoto.

## Revisão pendente

A skill local `lgpd-governanca` exige revisor identificado para alterações em
logs que podem conter dados pessoais e para a definição de retenção. O checkout
não nomeia um revisor responsável. Não alterei a coleta, a sanitização ou o
expurgo automático nesta etapa; falta validar quais campos são necessários,
como mascará-los e como executar o período de retenção em cada ambiente.

Foi enviada ao usuário uma pergunta para indicar o responsável de revisão.
