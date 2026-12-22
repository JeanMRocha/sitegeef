# Papéis personalizados de acesso

## Administração

Abra **Administração → Usuários e Permissões → Administrar papéis RBAC** ou
acesse `/admin/usuarios/papeis`. O catálogo agrupa permissões nomeadas pelo
módulo. Crie um papel com nome, módulo, descrição opcional e as permissões
necessárias; usuários podem acumular mais de um papel na tela de detalhe de
usuário.

Papéis marcados como sistema permanecem protegidos. Um papel personalizado pode
ter suas permissões substituídas pela tela de administração. Antes de excluir,
remova o papel dos usuários; o banco também valida essa condição e grava uma
auditoria para criação, edição, atribuição, remoção e exclusão.

As RPCs exigem a permissão administrativa RBAC, conferem os IDs do catálogo,
usam transações PostgreSQL e não concedem escrita direta nas tabelas. Falhas de
autorização são repetidas no banco. Permissões específicas podem ser negadas
individualmente por override no detalhe do usuário, prevalecendo sobre os papéis.

## Verificação local

```powershell
npm run db:local:prepare
npm run db:local:reset
npm run db:local:import
npm run db:local:test-rbac-roles
npm test -- tests/admin-users-security.test.ts
npm run type-check
```

A migration está em `prepared_local`. Aplique ao projeto remoto somente no gate
operacional de implantação, após verificar o histórico e o perfil isolado
`supabase-geef`.
