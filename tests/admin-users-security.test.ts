import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireAdministrator, createServiceRoleClient, createClient } = vi.hoisted(() => ({
  requireAdministrator: vi.fn(),
  createServiceRoleClient: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireAdministrator }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/areas/invalidate-user-area', () => ({ invalidateUserAreaCache: vi.fn() }));

import {
  getPessoasSemLogin,
  getUserRbacRoles,
  getUsuarioById,
  getUsuarios,
  grantLogin,
  revokeLogin,
  setUserPermissionOverride,
  setUserRbacRole,
  updateUsuario,
} from '@/app/admin/usuarios/actions';

describe('proteção administrativa de usuários e RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdministrator.mockRejectedValue(new Error('Access denied: administrator required'));
  });

  it.each([
    ['listar usuários', () => getUsuarios()],
    ['consultar usuário', () => getUsuarioById('user-id')],
    ['listar pessoas sem login', () => getPessoasSemLogin()],
    ['conceder login', () => grantLogin('person-id', 'user@example.local', 'QA')],
    ['alterar permissões legadas', () => updateUsuario('user-id', { pode_biblioteca: true })],
    ['revogar login', () => revokeLogin('user-id')],
    ['listar papéis', () => getUserRbacRoles('user-id')],
    ['atribuir papel', () => setUserRbacRole('user-id', 'role-id', true)],
    ['definir exceção de permissão', () => setUserPermissionOverride('user-id', 'permission-id', 'true')],
  ])('bloqueia %s antes de acessar os dados', async (_name, action) => {
    await expect(action()).rejects.toThrow('administrator required');
    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });
});
