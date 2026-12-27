# QA — Admin não pede login para quem já está logado (27/12/2026)

Relato de Jean: logado na Minha Área, ao entrar no painel admin foi
solicitado login novamente.

## Causa

`app/admin/layout.tsx` envolvia `auth.getUser()` num timeout de 4,5s com
fallback `{ user: null }` e ignorava o `error` retornado. Demora ou falha
de rede ao confirmar a sessão virava "não logado" e redirect para
`/login?next=/admin`, mesmo com a sessão válida. A Minha Área lê a sessão
sem timeout, por isso ela abria normalmente. O login compacto (#51) não
tocou lógica de autenticação.

## Correção

- `lib/auth/sessao-admin.ts`: regra pura — autenticado, sem-sessão ou
  transitório (timeout, erro de rede, 429/5xx). Só sem-sessão vai ao login.
- Admin: timeout com sentinela própria; falha transitória tenta de novo
  uma vez e depois mostra "Não foi possível confirmar sua sessão" com
  Tentar de novo, sem pedir login.
- Login: `error=session_expired` (que o middleware já enviava) passa a
  mostrar "Sua sessão expirou. Entre de novo para continuar."

## Testes

`tests/sessao-admin.test.ts`: timeout/erro de rede não mandam para o
login; sem sessão de verdade manda; layout sem o fallback antigo;
mensagem de sessão expirada presente.

## Validação

Sintaxe conferida com esbuild, site não rodado localmente. Após
merge+deploy, conferir no celular: logado na Minha Área, entrar no admin
sem pedir login. Sem migration nem mudança de permissão.
