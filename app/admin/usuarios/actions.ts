'use server';

import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { invalidateUserAreaCache } from '@/lib/areas/invalidate-user-area';
import { calculateOffset } from '@/lib/admin/query-helpers';
import { requireAdministrator } from '@/lib/auth/permissions';

type AuthUserMetadata = {
  full_name?: string;
  name?: string;
  is_test?: boolean;
  test_account?: boolean;
};

type AuthUserRecord = {
  id: string;
  email?: string | null;
  created_at?: string;
  confirmed_at?: string | null;
  user_metadata?: AuthUserMetadata | null;
};

type UsuarioSistemaRow = {
  id: string;
  perfil?: string | null;
  pessoa_id?: string | null;
  pode_escalas?: boolean | null;
  pode_biblioteca?: boolean | null;
  pode_livraria?: boolean | null;
  pode_financeiro?: boolean | null;
  pode_pessoas?: boolean | null;
  pode_publicar?: boolean | null;
  pode_mediunidade?: boolean | null;
  pode_atendimento?: boolean | null;
  pode_apse?: boolean | null;
  pessoas?: {
    nome?: string | null;
    email?: string | null;
  } | null;
};

type UsuarioListaItem = {
  id: string;
  email: string | null;
  nome: string;
  perfil: string;
  pessoa_id: string | null;
  pode_escalas: boolean;
  pode_biblioteca: boolean;
  pode_livraria: boolean;
  pode_financeiro: boolean;
  pode_pessoas: boolean;
  pode_publicar: boolean;
  pode_mediunidade: boolean;
  pode_atendimento: boolean;
  pode_apse: boolean;
  created_at?: string;
  confirmed_at?: string | null;
  has_admin_record: boolean;
  pessoas?: {
    nome?: string | null;
    email?: string | null;
  } | null;
};

type UsuarioDetalhe = UsuarioListaItem & {
  auth_user?: AuthUserRecord | null;
};

type PessoaDisponivel = {
  id: string;
  nome: string | null;
  email?: string | null;
};

const TEST_EMAIL_PATTERNS = [/^codex-profile-/i, /^codex-test-/i];

function isTestAuthUser(user: AuthUserRecord) {
  const email = String(user?.email || '').toLowerCase();

  if (!email) return false;

  if (TEST_EMAIL_PATTERNS.some((pattern) => pattern.test(email))) {
    return true;
  }

  if (user?.user_metadata?.is_test === true || user?.user_metadata?.test_account === true) {
    return true;
  }

  return false;
}

async function listAllAuthUsers(supabase: ReturnType<typeof createServiceRoleClient>) {
  const pageSize = 100;
  let page = 1;
  let allUsers: AuthUserRecord[] = [];
  let lastPage = 1;

  while (page <= lastPage) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: pageSize,
    });

    if (error) return [];

    const pageUsers = (data?.users || []) as AuthUserRecord[];
    allUsers = allUsers.concat(pageUsers);
    lastPage = data?.lastPage || page;

    if (!data?.nextPage) break;
    page = data.nextPage;
  }

  return allUsers.filter((user) => !isTestAuthUser(user));
}

export async function getUsuarios(page = 1) {
  await requireAdministrator();
  const supabase = createServiceRoleClient();
  const pageSize = 20;

  try {
    const authRows = await listAllAuthUsers(supabase);
    const authIds = authRows.map((user) => user.id);
    let adminRows: UsuarioSistemaRow[] = [];

    if (authIds.length > 0) {
      const { data } = await supabase
        .from('usuarios_sistema')
        .select(
          `
          id,
          perfil,
          pessoa_id,
          pode_escalas,
          pode_biblioteca,
          pode_livraria,
          pode_financeiro,
          pode_pessoas,
          pode_publicar,
          pode_mediunidade,
          pode_atendimento,
          pode_apse,
          pessoas (nome, email)
        `
        )
        .in('id', authIds);

      adminRows = (data || []) as UsuarioSistemaRow[];
    }

    const adminMap = new Map<string, UsuarioSistemaRow>(adminRows.map((row) => [row.id, row]));
    const startIndex = calculateOffset(page, pageSize);
    const endIndex = startIndex + pageSize;
    const pageUsers = authRows.slice(startIndex, endIndex);

    const usuarios = pageUsers.map((user) => {
      const adminRow = adminMap.get(user.id);
      const pessoa = adminRow?.pessoas ?? null;

      return {
        id: user.id,
        email: user.email || pessoa?.email || null,
        nome:
          pessoa?.nome ||
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email ||
          'Sem nome',
        perfil: adminRow?.perfil || 'publico',
        pessoa_id: adminRow?.pessoa_id || null,
        pode_escalas: Boolean(adminRow?.pode_escalas),
        pode_biblioteca: Boolean(adminRow?.pode_biblioteca),
        pode_livraria: Boolean(adminRow?.pode_livraria),
        pode_financeiro: Boolean(adminRow?.pode_financeiro),
        pode_pessoas: Boolean(adminRow?.pode_pessoas),
        pode_publicar: Boolean(adminRow?.pode_publicar),
        pode_mediunidade: Boolean(adminRow?.pode_mediunidade),
        pode_atendimento: Boolean(adminRow?.pode_atendimento),
        pode_apse: Boolean(adminRow?.pode_apse),
        created_at: user.created_at,
        confirmed_at: user.confirmed_at,
        has_admin_record: Boolean(adminRow),
        pessoas: pessoa,
      } satisfies UsuarioListaItem;
    });

    return {
      usuarios,
      total: authRows.length,
      page,
      pageSize,
      erro: null as string | null,
    };
  } catch {
    return {
      usuarios: [],
      total: 0,
      page,
      pageSize,
      erro: 'Não foi possível carregar a lista de usuários.',
    };
  }
}

export async function getUsuarioById(id: string) {
  await requireAdministrator();
  const supabase = createServiceRoleClient();

  try {
    const [{ data: authUser, error: authError }, { data: adminRecord }] = await Promise.all([
      supabase.auth.admin.getUserById(id),
      supabase
        .from('usuarios_sistema')
        .select(
          `
          *,
          pessoas (*)
        `
        )
        .eq('id', id)
        .maybeSingle(),
    ]);

    if (authError) throw authError;
    if (!authUser?.user && !adminRecord) {
      return null;
    }

    const user = authUser?.user as AuthUserRecord | undefined;

    if (user && isTestAuthUser(user)) {
      return null;
    }

    const pessoa = adminRecord?.pessoas ?? null;

    return {
      id: user?.id || adminRecord?.id || id,
      email: user?.email || pessoa?.email || null,
      nome:
        pessoa?.nome ||
        user?.user_metadata?.full_name ||
        user?.user_metadata?.name ||
        user?.email ||
        'Sem nome',
      perfil: adminRecord?.perfil || 'publico',
      pessoa_id: adminRecord?.pessoa_id || null,
      pode_escalas: Boolean(adminRecord?.pode_escalas),
      pode_biblioteca: Boolean(adminRecord?.pode_biblioteca),
      pode_livraria: Boolean(adminRecord?.pode_livraria),
      pode_financeiro: Boolean(adminRecord?.pode_financeiro),
      pode_pessoas: Boolean(adminRecord?.pode_pessoas),
      pode_publicar: Boolean(adminRecord?.pode_publicar),
      pode_mediunidade: Boolean(adminRecord?.pode_mediunidade),
      pode_atendimento: Boolean(adminRecord?.pode_atendimento),
      pode_apse: Boolean(adminRecord?.pode_apse),
      has_admin_record: Boolean(adminRecord),
      pessoas: pessoa,
      auth_user: user || null,
    } satisfies UsuarioDetalhe;
  } catch {
    return null;
  }
}

export async function getPessoasSemLogin() {
  await requireAdministrator();
  const supabase = createServiceRoleClient();

  try {
    const { data: todasPessoas, error: erroTodas } = await supabase.from('pessoas').select('id, nome, email');

    if (erroTodas) throw erroTodas;

    const { data: usuariosExistentes, error: erroUsuarios } = await supabase
      .from('usuarios_sistema')
      .select('pessoa_id');

    if (erroUsuarios) throw erroUsuarios;

    const pessoasComLogin = new Set((usuariosExistentes || []).map((u: { pessoa_id?: string | null }) => u.pessoa_id));

    return {
      pessoas: (todasPessoas || []).filter((p: PessoaDisponivel) => !pessoasComLogin.has(p.id)),
      erro: null as string | null,
    };
  } catch {
    return {
      pessoas: [],
      erro: 'Não foi possível carregar as pessoas disponíveis.',
    };
  }
}

export async function grantLogin(
  userId: string,
  pessoaId: string,
  perfil: string,
  permissoes: {
    pode_escalas?: boolean;
    pode_biblioteca?: boolean;
    pode_livraria?: boolean;
    pode_financeiro?: boolean;
    pode_pessoas?: boolean;
    pode_publicar?: boolean;
    pode_mediunidade?: boolean;
    pode_atendimento?: boolean;
    pode_apse?: boolean;
  } = {}
) {
  await requireAdministrator();
  const supabase = createServiceRoleClient();

  const { error } = await supabase.from('usuarios_sistema').insert([
    {
      id: userId,
      pessoa_id: pessoaId,
      perfil,
      pode_escalas: permissoes.pode_escalas || false,
      pode_biblioteca: permissoes.pode_biblioteca || false,
      pode_livraria: permissoes.pode_livraria || false,
      pode_financeiro: permissoes.pode_financeiro || false,
      pode_pessoas: permissoes.pode_pessoas || false,
      pode_publicar: permissoes.pode_publicar || false,
      pode_mediunidade: permissoes.pode_mediunidade || false,
      pode_atendimento: permissoes.pode_atendimento || false,
      pode_apse: permissoes.pode_apse || false,
    },
  ]);

  if (error) return null;

  invalidateUserAreaCache();
  return { success: true };
}

export async function updateUsuario(
  id: string,
  data: {
    perfil?: string;
    pode_escalas?: boolean;
    pode_biblioteca?: boolean;
    pode_livraria?: boolean;
    pode_financeiro?: boolean;
    pode_pessoas?: boolean;
    pode_publicar?: boolean;
    pode_mediunidade?: boolean;
    pode_atendimento?: boolean;
    pode_apse?: boolean;
  }
) {
  await requireAdministrator();
  const supabase = await createClient();
  const { data: updated, error } = await supabase.rpc('admin_update_system_user', {
    p_user_id: id,
    p_data: data,
  });

  if (error || updated !== true) return null;

  invalidateUserAreaCache();
  return { success: true };
}

export async function revokeLogin(id: string) {
  await requireAdministrator();
  const supabase = createServiceRoleClient();

  const { error } = await supabase.from('usuarios_sistema').delete().eq('id', id);

  if (error) return { success: false };

  invalidateUserAreaCache();
  return { success: true };
}

export async function getUserRbacRoles(userId: string) {
  await requireAdministrator();
  const supabase = await createClient();
  const [{ data: roles }, { data: assignments }, { data: audit }, { data: permissions }, { data: overrides }] = await Promise.all([
    supabase.from('rbac_roles').select('id, role_key, nome, modulo').eq('ativo', true).order('modulo').order('nome'),
    supabase.from('rbac_user_roles').select('role_id').eq('user_id', userId),
    supabase.from('rbac_audit_log').select('id, acao, detalhes, criado_em').eq('alvo_usuario_id', userId).order('criado_em', { ascending: false }).limit(10),
    supabase.from('rbac_permissions').select('id, permission_key, nome, modulo').order('modulo').order('nome'),
    supabase.from('rbac_permission_overrides').select('permission_id, permitido').eq('user_id', userId),
  ]);
  return {
    roles: roles || [],
    assignedRoleIds: new Set((assignments || []).map((assignment) => assignment.role_id)),
    audit: audit || [],
    permissions: permissions || [],
    overrides: new Map((overrides || []).map((override) => [override.permission_id, override.permitido])),
  };
}

export async function setUserRbacRole(userId: string, roleId: string, assigned: boolean) {
  await requireAdministrator();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rbac_set_user_role', {
    p_user_id: userId,
    p_role_id: roleId,
    p_assigned: assigned,
  });
  if (error || data !== true) return { success: false };
  invalidateUserAreaCache();
  revalidatePath(`/admin/usuarios/${userId}`);
  return { success: true };
}

export async function setUserPermissionOverride(userId: string, permissionId: string, value: 'true' | 'false' | 'inherit') {
  await requireAdministrator();
  const supabase = await createClient();
  const result = value === 'inherit'
    ? await supabase.rpc('rbac_clear_permission_override', { p_user_id: userId, p_permission_id: permissionId })
    : await supabase.rpc('rbac_set_permission_override', {
      p_user_id: userId,
      p_permission_id: permissionId,
      p_permitido: value === 'true',
    });
  if (result.error || result.data !== true) return { success: false };
  invalidateUserAreaCache();
  revalidatePath(`/admin/usuarios/${userId}`);
  return { success: true };
}

export async function getRbacRoleManagement() {
  await requireAdministrator();
  const supabase = await createClient();
  const [{ data: roles, error: rolesError }, { data: permissions, error: permissionsError }, { data: rolePermissions, error: rolePermissionsError }, { data: assignments, error: assignmentsError }] = await Promise.all([
    supabase.from('rbac_roles').select('id, role_key, nome, modulo, descricao, sistema').eq('ativo', true).order('modulo').order('nome'),
    supabase.from('rbac_permissions').select('id, permission_key, nome, modulo').order('modulo').order('nome'),
    supabase.from('rbac_role_permissions').select('role_id, permission_id'),
    supabase.from('rbac_user_roles').select('role_id'),
  ]);
  if (rolesError || permissionsError || rolePermissionsError || assignmentsError) {
    throw new Error('Não foi possível carregar os papéis e permissões.');
  }
  return {
    roles: roles || [],
    permissions: permissions || [],
    rolePermissions: rolePermissions || [],
    assignmentCounts: (assignments || []).reduce((counts: Record<string, number>, assignment: { role_id: string }) => {
      counts[assignment.role_id] = (counts[assignment.role_id] || 0) + 1;
      return counts;
    }, {}),
  };
}

function parseRbacRoleForm(formData: FormData) {
  const nome = String(formData.get('nome') || '').trim();
  const modulo = String(formData.get('modulo') || '').trim().toLowerCase();
  const descricao = String(formData.get('descricao') || '').trim();
  const permissionIds = formData.getAll('permission_ids').map(String);
  if (nome.length < 2 || nome.length > 120 || !/^[a-z][a-z0-9_-]{0,63}$/.test(modulo) || descricao.length > 500
    || permissionIds.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    || new Set(permissionIds).size !== permissionIds.length) return null;
  return { nome, modulo, descricao: descricao || null, permissionIds };
}

export async function createRbacRole(formData: FormData) {
  await requireAdministrator();
  const data = parseRbacRoleForm(formData);
  if (!data) return { success: false };
  const slug = data.nome.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55);
  if (!slug) return { success: false };
  const supabase = await createClient();
  const { data: roleId, error } = await supabase.rpc('rbac_criar_papel', {
    p_role_key: `custom:${slug}-${randomUUID().slice(0, 8)}`,
    p_nome: data.nome,
    p_modulo: data.modulo,
    p_descricao: data.descricao,
    p_permission_ids: data.permissionIds,
  });
  if (error || typeof roleId !== 'string') return { success: false };
  revalidatePath('/admin/usuarios');
  revalidatePath('/admin/usuarios/papeis');
  return { success: true };
}

export async function updateRbacRole(roleId: string, formData: FormData) {
  await requireAdministrator();
  const data = parseRbacRoleForm(formData);
  if (!data) return { success: false };
  const supabase = await createClient();
  const { data: updated, error } = await supabase.rpc('rbac_atualizar_papel', {
    p_role_id: roleId,
    p_nome: data.nome,
    p_modulo: data.modulo,
    p_descricao: data.descricao,
    p_permission_ids: data.permissionIds,
  });
  if (error || updated !== true) return { success: false };
  revalidatePath('/admin/usuarios');
  revalidatePath('/admin/usuarios/papeis');
  return { success: true };
}

export async function deleteRbacRole(roleId: string) {
  await requireAdministrator();
  const supabase = await createClient();
  const { data: deleted, error } = await supabase.rpc('rbac_excluir_papel', { p_role_id: roleId });
  if (error || deleted !== true) return { success: false };
  revalidatePath('/admin/usuarios');
  revalidatePath('/admin/usuarios/papeis');
  return { success: true };
}
