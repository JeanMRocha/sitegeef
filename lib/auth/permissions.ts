import { createClient } from '@/lib/supabase/server';

export type PermissionFlag =
  | 'pode_escalas'
  | 'pode_biblioteca'
  | 'pode_biblioteca_consultar'
  | 'pode_biblioteca_operar'
  | 'pode_aprovar_aquisicoes_biblioteca'
  | 'pode_livraria'
  | 'pode_financeiro'
  | 'pode_pessoas'
  | 'pode_publicar'
  | 'pode_mediunidade'
  | 'pode_atendimento'
  | 'pode_apse'
  | 'pode_administrar_usuarios'
  | 'pode_gerenciar_tarefas'
  | 'pode_gerenciar_departamentos'
  | 'pode_auditar_antecedentes';

const permissionFlags: PermissionFlag[] = [
  'pode_escalas', 'pode_biblioteca', 'pode_biblioteca_consultar', 'pode_biblioteca_operar', 'pode_aprovar_aquisicoes_biblioteca', 'pode_livraria', 'pode_financeiro', 'pode_pessoas',
  'pode_publicar', 'pode_mediunidade', 'pode_atendimento', 'pode_apse', 'pode_administrar_usuarios',
  'pode_gerenciar_tarefas', 'pode_gerenciar_departamentos', 'pode_auditar_antecedentes',
];

async function applyEffectiveRbacPermissions<T extends Record<string, unknown>>(
  supabase: Awaited<ReturnType<typeof createClient>>,
  permissions: T,
): Promise<T> {
  const effectivePermissions: Record<string, unknown> = { ...permissions };
  try {
    const { data, error } = await supabase.rpc('get_my_system_permissions');
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) return permissions;

    for (const permission of permissionFlags) {
      if (typeof data[permission] === 'boolean') effectivePermissions[permission] = data[permission];
    }
  } catch {
    // Keep legacy flags available until the RBAC migration is present remotely.
  }
  return effectivePermissions as T;
}

export async function getUserPermissions() {
  const supabase = await createClient();
  let user = null;

  try {
    const authResult = await supabase.auth.getUser();
    user = authResult.data.user;
  } catch (_error) {
    return null;
  }

  if (!user) {
    return null;
  }

  try {
    const { data: usuarioSistema } = await supabase
      .from('usuarios_sistema')
      .select('id, pessoa_id, perfil, pode_escalas, pode_biblioteca, pode_livraria, pode_financeiro, pode_pessoas, pode_publicar, pode_mediunidade, pode_atendimento, pode_apse')
      .eq('id', user.id)
      .maybeSingle();

    if (usuarioSistema) {
      const userPermissions = { ...usuarioSistema } as typeof usuarioSistema & {
        pode_administrar_usuarios?: boolean;
        pode_biblioteca_consultar?: boolean;
        pode_biblioteca_operar?: boolean;
        pode_aprovar_aquisicoes_biblioteca?: boolean;
        pode_gerenciar_tarefas?: boolean;
        pode_gerenciar_departamentos?: boolean;
        pode_auditar_antecedentes?: boolean;
      };
      return applyEffectiveRbacPermissions(supabase, userPermissions);
    }
  } catch (error) {
    void error;
  }

  const appMetadata = (user.app_metadata ?? {}) as Record<string, unknown>;
  const siteRole = typeof appMetadata.site_role === 'string' ? appMetadata.site_role : null;

  return applyEffectiveRbacPermissions(supabase, {
    id: user.id,
    pessoa_id: null,
    perfil: siteRole ?? 'publico',
    pode_escalas: appMetadata.pode_escalas === true,
    pode_biblioteca: appMetadata.pode_biblioteca === true,
    pode_biblioteca_consultar: appMetadata.pode_biblioteca_consultar === true,
    pode_biblioteca_operar: appMetadata.pode_biblioteca_operar === true,
    pode_aprovar_aquisicoes_biblioteca: appMetadata.pode_aprovar_aquisicoes_biblioteca === true,
    pode_livraria: appMetadata.pode_livraria === true,
    pode_financeiro: appMetadata.pode_financeiro === true,
    pode_pessoas: appMetadata.pode_pessoas === true,
    pode_publicar: appMetadata.pode_publicar === true,
    pode_mediunidade: appMetadata.pode_mediunidade === true,
    pode_atendimento: appMetadata.pode_atendimento === true,
    pode_apse: appMetadata.pode_apse === true,
    pode_administrar_usuarios: appMetadata.pode_administrar_usuarios === true,
    pode_gerenciar_tarefas: appMetadata.pode_gerenciar_tarefas === true,
    pode_gerenciar_departamentos: appMetadata.pode_gerenciar_departamentos === true,
    pode_auditar_antecedentes: appMetadata.pode_auditar_antecedentes === true,
  });
}

export async function requirePermission(permission: PermissionFlag, _redirectPath = '/admin') {
  const permissions = await getUserPermissions();

  if (!permissions || !permissions[permission]) {
    throw new Error(`Access denied: ${permission} required`);
  }

  return permissions;
}

export async function checkPermission(permission: PermissionFlag): Promise<boolean> {
  const permissions = await getUserPermissions();
  if (!permissions) return false;
  if (permissions[permission] === true) return true;
  const supabase = await createClient();
  if (supabase && typeof supabase.rpc === 'function') {
    try {
      const { data, error } = await supabase.rpc('has_system_permission', { p_permission: permission });
      if (!error && typeof data === 'boolean') return data;
    } catch {
      // Keep the legacy administrator fallback available until the RBAC RPC is deployed.
    }
  }
  return permissions.perfil === 'administrador';
}

export async function checkModuleAccess(permission: PermissionFlag, profiles: string[] = []): Promise<boolean> {
  const permissions = await getUserPermissions();
  if (!permissions) return false;
  const supabase = await createClient();
  if (supabase && typeof supabase.rpc === 'function') {
    try {
      const { data, error } = await supabase.rpc('has_system_permission', { p_permission: permission });
      if (!error && typeof data === 'boolean') return data;
    } catch {
      // Keep the legacy profile fallback available until the RBAC RPC is deployed.
    }
  }
  return permissions.perfil === 'administrador' || profiles.includes(permissions.perfil) || permissions[permission] === true;
}

export async function requireModuleAccess(
  permission: PermissionFlag,
  profiles: string[] = [],
) {
  const permissions = await getUserPermissions();
  if (!permissions) {
    throw new Error(`Access denied: ${permission} required`);
  }
  const supabase = await createClient();
  if (supabase && typeof supabase.rpc === 'function') {
    try {
      const { data, error } = await supabase.rpc('has_system_permission', { p_permission: permission });
      if (!error && typeof data === 'boolean') {
        if (!data) throw new Error(`Access denied: ${permission} required`);
        return permissions;
      }
    } catch (error) {
      if (error instanceof Error && error.message === `Access denied: ${permission} required`) throw error;
      // Keep the legacy profile fallback available until the RBAC RPC is deployed.
    }
  }
  if (permissions.perfil === 'administrador' || profiles.includes(permissions.perfil) || permissions[permission] === true) return permissions;
  throw new Error(`Access denied: ${permission} required`);
}

export async function requireAdministrator() {
  const permissions = await getUserPermissions();
  if (!permissions) {
    throw new Error('Access denied: administrator required');
  }
  if (permissions.pode_administrar_usuarios === true) return permissions;

  const supabase = await createClient();
  if (supabase && typeof supabase.rpc === 'function') {
    try {
      const { data, error } = await supabase.rpc('has_system_permission', {
        p_permission: 'pode_administrar_usuarios',
      });
      if (!error && typeof data === 'boolean') {
        if (data) return permissions;
        throw new Error('Access denied: administrator required');
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'Access denied: administrator required') throw error;
      // Keep the legacy administrator profile available until the RBAC RPC is deployed.
    }
  }
  if (permissions.perfil === 'administrador') return permissions;
  throw new Error('Access denied: administrator required');
}
