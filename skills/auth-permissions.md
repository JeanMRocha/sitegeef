# Sistema de Permissões GEEF

## Objetivo

GEEF resolve permissões efetivas por RBAC no banco. Os campos booleanos de
`usuarios_sistema` e `app_metadata` continuam como compatibilidade durante a
migração, mas a UI e os guards devem consumir o resultado efetivo do servidor.

## Quando usar

- Proteger um endpoint ou action (ex: só admin pode deletar)
- Exibir/ocultar UI baseado em permissão
- Criar novo papel com permissões
- Entender fluxo de auth + permissões

## Permissões disponíveis

**Arquivo:** `lib/auth/permissions.ts`

```typescript
export type PermissionFlag =
  | 'pode_escalas'       // Escalas/agendamentos
  | 'pode_biblioteca'    // Biblioteca/empréstimos
  | 'pode_livraria'      // Livraria/produtos
  | 'pode_financeiro'    // Financeiro/contas
  | 'pode_pessoas'       // Cadastro de pessoas
  | 'pode_publicar'      // Publicações/conteúdo
  | 'pode_mediunidade'   // Mediunidade/grupos
  | 'pode_atendimento'   // Atendimento/acolhimento
  | 'pode_apse';         // APSE/assistência social
```

## Como verificar permissão

### 1. Em server actions

**Lançar erro se não tem permissão:**

```typescript
"use server";
import { requirePermission } from "@/lib/auth/permissions";

export async function deletePessoa(id: string) {
  // Lança erro se usuário não tem permissão
  await requirePermission("pode_pessoas");

  // Código só executa se tem permissão
  const supabase = await createClient();
  await supabase.from("pessoas").delete().eq("id", id);
}
```

**Ou retornar booleano:**

```typescript
import { checkPermission } from "@/lib/auth/permissions";

export async function podeEditarFinanceiro(): Promise<boolean> {
  return checkPermission("pode_financeiro");
}
```

### 2. Em Server Components

```typescript
import { getUserPermissions } from "@/lib/auth/permissions";

export default async function FinanceiroPage() {
  const permissions = await getUserPermissions();

  if (!permissions?.pode_financeiro) {
    return <div>Acesso negado</div>;
  }

  return <div>Conteúdo financeiro</div>;
}
```

### 3. Em Client Components

Nunca chamar `getUserPermissions()` no client (retorna null). Em vez disso, passar permissões do server:

```typescript
// Server Component
import { getUserPermissions } from "@/lib/auth/permissions";

export default async function AdminDashboard() {
  const permissions = await getUserPermissions();

  return (
    <AdminContent 
      canEditPessoas={permissions?.pode_pessoas ?? false}
      canEditFinanceiro={permissions?.pode_financeiro ?? false}
    />
  );
}

// Client Component
"use client";
export function AdminContent({ canEditPessoas, canEditFinanceiro }: Props) {
  return (
    <>
      {canEditPessoas && <button>Editar Pessoas</button>}
      {canEditFinanceiro && <button>Editar Financeiro</button>}
    </>
  );
}
```

## Como permissões são atribuídas

### 1. Compatibilidade em `usuarios_sistema`

`usuarios_sistema` mantém as colunas booleanas usadas por integrações antigas.
Elas não devem ser o único caminho de atribuição de um acesso novo:

```sql
CREATE TABLE usuarios_sistema (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  pessoa_id UUID REFERENCES pessoas(id),
  perfil VARCHAR(50),  -- 'admin', 'editor', 'viewer', 'publico'
  pode_escalas BOOLEAN DEFAULT FALSE,
  pode_biblioteca BOOLEAN DEFAULT FALSE,
  pode_livraria BOOLEAN DEFAULT FALSE,
  pode_financeiro BOOLEAN DEFAULT FALSE,
  pode_pessoas BOOLEAN DEFAULT FALSE,
  pode_publicar BOOLEAN DEFAULT FALSE,
  pode_mediunidade BOOLEAN DEFAULT FALSE,
  pode_atendimento BOOLEAN DEFAULT FALSE,
  pode_apse BOOLEAN DEFAULT FALSE,
  criado_em TIMESTAMP DEFAULT NOW()
);
```

**Atribuir acesso novo:** use as ações administrativas auditadas, que chamam
`rbac_set_user_role` ou `rbac_set_permission_override` com um cliente autenticado.
Não grave flags via service role para contornar a trilha de auditoria.

```typescript
const supabase = await createClient();
await requireAdministrator();
const { error } = await supabase.rpc("rbac_set_user_role", {
  p_user_id: userId,
  p_role_id: roleId,
  p_enabled: true,
});
if (error) throw new Error("Não foi possível atribuir o papel.");
```

### 2. Via `app_metadata` (Supabase Auth)

Se usuário não estiver em `usuarios_sistema`, fallback para `auth.users.app_metadata`:

```typescript
export async function getUserPermissions() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return null;

  // Tentar tabela primeiro
  const { data: usuarioSistema } = await supabase
    .from("usuarios_sistema")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (usuarioSistema) {
    return usuarioSistema;
  }

  // Fallback: app_metadata
  const appMetadata = user.app_metadata ?? {};
  return {
    id: user.id,
    perfil: appMetadata.site_role ?? 'publico',
    pode_escalas: appMetadata.pode_escalas === true,
    // ... todos os pode_* flags
  };
}
```

## RBAC efetivo no GEEF

As tabelas `rbac_roles`, `rbac_permissions`, `rbac_role_permissions`,
`rbac_user_roles` e `rbac_permission_overrides` definem os acessos. O RPC
`has_system_permission` aplica override explícito primeiro, depois papel ativo,
permissão legada e metadado compatível. A função `get_my_system_permissions`
retorna o mapa para a sessão atual em uma chamada.

`getUserPermissions()` incorpora esse mapa às flags retornadas para os guards e
componentes. Quando o RPC ainda não existe em uma instalação remota, mantém as
flags existentes até a migration ser aplicada; depois da implantação, valide os
papéis e overrides antes de remover a compatibilidade.

Em server actions, proteja cada operação com `requireModuleAccess`,
`requirePermission` ou `requireAdministrator`. Ocultar um botão na UI não
substitui a verificação no servidor. Para operações RBAC, use os RPCs auditados:

```typescript
const { error } = await supabase.rpc("rbac_set_permission_override", {
  p_user_id: userId,
  p_permission_id: permissionId,
  p_permitido: true,
});
if (error) throw new Error("Não foi possível registrar o override.");
```

## Padrão: Proteção de formulários

Form com ação protegida:

```typescript
"use client";
import { deletePessoa } from "./actions";
import { useState } from "react";

export function DeleteForm({ id, userName }: { id: string; userName: string }) {
  const [error, setError] = useState("");

  async function handleDelete() {
    try {
      await deletePessoa(id);
      // Sucesso — redirecionar
    } catch (err: any) {
      setError(err.message);  // "Access denied: pode_pessoas required"
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleDelete(); }}>
      <p>Deletar {userName}?</p>
      <button type="submit">Confirmar</button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </form>
  );
}
```

## Checklist: Setup de permissões

- [ ] Tabelas RBAC, RPC de permissão efetiva e políticas RLS reproduzidas localmente
- [ ] Usuários admin têm registro em `usuarios_sistema`
- [ ] `lib/auth/permissions.ts` importado corretamente
- [ ] Guards server-side usados em actions e rotas sensíveis
- [ ] Concessões e negações RBAC cobertas por teste SQL
- [ ] UI renderiza com base em `getUserPermissions()`
- [ ] Client components recebem permissões do server
- [ ] Fallback legado removido somente após rollout e revisão de acessos
- [ ] Service role nunca exposto ao client

## Troubleshooting

**Erro: "Access denied: pode_pessoas required"**
- Usuário não tem essa permissão
- Verificar `usuarios_sistema` para esse user_id
- Confirmar papel ativo, permission mapping e override; não gravar flags por fora dos RPCs auditados

**`getUserPermissions()` retorna null em production**
- Usuário desautenticado?
- Verificar `NEXT_PUBLIC_SUPABASE_URL` e keys
- Verificar cookies estão sendo enviadas

**Permissão não aparece imediatamente após atribuir**
- Cache? Chamar `revalidatePath()` após atualizar
- Token obsoleto? Fazer logout + login
