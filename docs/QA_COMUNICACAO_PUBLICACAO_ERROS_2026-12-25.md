# QA — Comunicação: erros claros e auditáveis ao criar/salvar/excluir publicação

**Data:** 25/12/2026
**Tipo:** nota de PR (correção de lógica, visual mínimo). Base: `main` em
`f01bc9565a01d2c5f548f3181435c48e62264522`.
**Relação:** erro E4 do log de erros. Esta PR **não** corrige a causa de
permissão de escrita em `publicacoes` (RLS sem policy/grant de escrita,
migration `20261225140000...:148-158`) — isso é a PR-A. Sem a PR-A, criar
continua falhando, mas passa a falhar com mensagem específica, sem perder o
texto digitado e com log estruturado no servidor.

## Causa

- `app/admin/comunicacao/actions.ts:36` descartava o erro do Supabase
  (`if (error) return null`); update/delete retornavam só `{ success: false }`
  (linhas 54 e 64) e as leituras viravam `[]`/`null` silenciosos
  (linhas 11, 21 e 74).
- `app/admin/comunicacao/nova-publicacao/page.tsx:27-32` transformava qualquer
  falha em "Não foi possível criar a publicação." e redirecionava para a
  lista, perdendo título, tipo, autor e conteúdo digitados. O mesmo padrão
  existia na edição/exclusão (`app/admin/comunicacao/[id]/page.tsx:36-57`),
  incluindo perder edições não salvas quando a exclusão falhava.
- Update/delete de id inexistente ou filtrado por RLS retornavam sucesso,
  porque `lib/publicacoes-repository.ts:20-27` não pedia o retorno das
  linhas afetadas (0 linhas não gera erro no PostgREST).

## Mudança

- Novo `lib/publicacoes-resultado.ts`: resultado estruturado
  `{ success: true, data } | { success: false, error: { code, message } }`,
  mapeamento código do Supabase/Postgres → mensagem nossa para o usuário
  (42501 permissão, PGRST301 sessão expirada, 23503 autor não encontrado,
  23502/23514/22P02 validação, 23505 conflito, falha de conexão, demais
  códigos erro inesperado) e log estruturado de servidor. A mensagem,
  `details` e `hint` originais nunca vão para a tela nem para o log.
- `actions.ts`: criar/atualizar/excluir retornam o resultado estruturado,
  com validação prévia de título, autor e status; 0 linhas em
  update/delete vira `nao_encontrada_ou_sem_permissao`. Leituras mantêm o
  fallback `[]`/`null` do admin, mas registram a falha no log (exceto
  PGRST116, o "não encontrada" legítimo da edição).
- `lib/publicacoes-repository.ts`: update/delete com `.select("id")` para
  detectar 0 linhas. Nenhuma outra mudança de persistência.
- Novo `app/admin/comunicacao/publicacao-form.tsx` (componente cliente,
  `useActionState`): em caso de erro, a server action devolve
  `{ error, values }` sem redirect; a tela mostra banner `role="alert"` com
  a mensagem específica e os campos voltam com o digitado. Sucesso mantém o
  redirect com flash notice atual ("Publicação criada."/"salva."/"excluída.").
  Botão desabilita durante o envio ("Salvando..."/"Excluindo..."). Classes
  CSS existentes reutilizadas; nenhuma identidade visual nova.
- Log de servidor: uma linha JSON via `console.error` com
  `event`, `operacao`, `categoria`, `codigo_supabase`, `status`,
  `publicacao_id` (quando houver) e `timestamp`. Sem título, conteúdo,
  autor, e-mail ou payload.

## Risco

- Baixo/médio. É o primeiro `useActionState`/formulário cliente deste fluxo
  (não há outro `useActionState` no repo); validar manualmente criar,
  editar e excluir com erro forçado e com sucesso, inclusive no celular.
- `.select("id")` após update/delete exige policy de SELECT para devolver a
  linha. Hoje a leitura de editor e a escrita proposta na PR-A usam a mesma
  permissão (`pode_publicar`); se a PR-A mudar esse desenho, revisar aqui
  para não gerar falso "não encontrada ou sem permissão".
- Mudança de contrato interno: `createPublicacao` não retorna mais a linha
  nem `null`. Chamadores conferidos por busca de código: só
  `nova-publicacao/page.tsx`, `[id]/page.tsx` e o teste de regressão
  (mais referências textuais em `scripts/comp-gate.mjs:132`, cuja regra —
  actions sem `.from('publicacoes')` — continua atendida).
- Log novo nas leituras pode gerar ruído se houver falha recorrente de
  leitura; é intencional para distinguir lista vazia real de falha, e não
  inclui dado pessoal. Retenção é a dos logs do contêiner/Coolify.
- Sem migration, sem mudança de schema, sem mudança de permissão.

## Validação

- `tests/comunicacao-session-regression.test.ts` estendido: sucesso de
  criar/salvar/excluir continua com redirect + flash; falha de
  criar/salvar/excluir retorna estado com mensagem específica e valores
  preservados, sem redirect; teste de sessão (proxy) inalterado.
- Novo `tests/comunicacao-actions-erros.test.ts`: 42501 vira
  `permissao_negada` sem vazar mensagem/detalhe do Postgres; log JSON com
  código e operação, sem título/conteúdo/autor; validação sem chamar o
  banco; 23503, conexão e código desconhecido mapeados; update/delete com
  0 linhas não fingem sucesso; sucesso inalterado.
- Rodar antes do merge: `npm test -- tests/comunicacao-session-regression.test.ts tests/comunicacao-actions-erros.test.ts`,
  `npm run type-check`, `npm run lint`, `npm run gate:comp` e a suíte
  completa no CI do sha exato.
- Conferência manual: forçar erro de permissão (antes da PR-A o próprio E4
  serve de teste), confirmar mensagem na tela, texto preservado, banner
  focado e linha `publicacoes_erro` no log do servidor com `42501`.

## Rollback

Reverter o commit da PR. Não há migration nem dado gravado por esta mudança;
o formulário volta ao redirect com mensagem genérica e as actions ao retorno
anterior. Nenhuma limpeza de dados é necessária.
