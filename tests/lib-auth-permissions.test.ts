import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getUserPermissions, requirePermission, checkPermission, checkModuleAccess, requireModuleAccess, requireAdministrator, type PermissionFlag } from '@/lib/auth/permissions';
import * as supabaseServer from '@/lib/supabase/server';

vi.mock('@/lib/supabase/server');

const mockCreateClient = vi.mocked(supabaseServer.createClient);

describe('lib/auth/permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getUserPermissions', () => {
    it('returns null when user is not authenticated', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: null },
          }),
        },
      } as any);

      const result = await getUserPermissions();
      expect(result).toBeNull();
    });

    it('returns null when getUser throws error', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockRejectedValueOnce(new Error('Auth error')),
        },
      } as any);

      const result = await getUserPermissions();
      expect(result).toBeNull();
    });

    it('returns user permissions from database', async () => {
      const mockUser = { id: 'user-123', app_metadata: {} };
      const mockUserSistema = {
        id: 'user-123',
        pessoa_id: 'pessoa-456',
        perfil: 'admin',
        pode_escalas: true,
        pode_biblioteca: true,
        pode_livraria: false,
        pode_financeiro: true,
        pode_pessoas: true,
        pode_publicar: false,
        pode_mediunidade: true,
        pode_atendimento: true,
        pode_apse: false,
      };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: mockUserSistema,
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await getUserPermissions();
      expect(result).toEqual(mockUserSistema);
      expect(result?.pode_escalas).toBe(true);
      expect(result?.pode_biblioteca).toBe(true);
    });

    it.each([
      { legacy: false, effective: true, expected: true, name: 'RBAC concede permissão ao usuário' },
      { legacy: true, effective: false, expected: false, name: 'override RBAC nega flag legada concedida' },
    ])('aplica $name à interface', async ({ legacy, effective, expected }) => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: { id: 'user-123', pessoa_id: null, perfil: 'leitor', pode_biblioteca: legacy },
              }),
            }),
          }),
        }),
        rpc: vi.fn().mockResolvedValueOnce({ data: { pode_biblioteca: effective }, error: null }),
      } as any);

      const result = await getUserPermissions();

      expect(result?.pode_biblioteca).toBe(expected);
    });

    it('falls back to app_metadata when database query fails', async () => {
      const mockUser = {
        id: 'user-123',
        app_metadata: {
          site_role: 'moderador',
          pode_escalas: true,
          pode_pessoas: false,
          pode_mediunidade: true,
        },
      };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: null,
                error: new Error('DB error'),
              }),
            }),
          }),
        }),
      } as any);

      const result = await getUserPermissions();
      expect(result).toEqual({
        id: 'user-123',
        pessoa_id: null,
        perfil: 'moderador',
        pode_escalas: true,
        pode_biblioteca: false,
        pode_biblioteca_consultar: false,
        pode_biblioteca_operar: false,
        pode_aprovar_aquisicoes_biblioteca: false,
        pode_livraria: false,
        pode_financeiro: false,
        pode_pessoas: false,
        pode_publicar: false,
        pode_mediunidade: true,
        pode_atendimento: false,
        pode_apse: false,
        pode_administrar_usuarios: false,
        pode_gerenciar_tarefas: false,
        pode_gerenciar_departamentos: false,
        pode_auditar_antecedentes: false,
      });
    });

    it('defaults to publico role when site_role is not set', async () => {
      const mockUser = {
        id: 'user-123',
        app_metadata: {},
      };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await getUserPermissions();
      expect(result?.perfil).toBe('publico');
      expect(result?.pode_escalas).toBe(false);
    });
  });

  describe('requirePermission', () => {
    it('throws error when permission is denied', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: null },
          }),
        },
      } as any);

      await expect(requirePermission('pode_financeiro')).rejects.toThrow(
        'Access denied: pode_financeiro required',
      );
    });

    it('returns permissions when permission is granted', async () => {
      const mockUser = { id: 'user-123', app_metadata: { pode_financeiro: true } };
      const mockPerms = {
        id: 'user-123',
        pessoa_id: null,
        perfil: 'admin',
        pode_escalas: true,
        pode_biblioteca: true,
        pode_livraria: true,
        pode_financeiro: true,
        pode_pessoas: true,
        pode_publicar: true,
        pode_mediunidade: true,
        pode_atendimento: true,
        pode_apse: true,
      };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: mockPerms,
              }),
            }),
          }),
        }),
      } as any);

      const result = await requirePermission('pode_financeiro');
      expect(result).toEqual(mockPerms);
    });

    it('throws error when permission flag is false', async () => {
      const mockUser = { id: 'user-123', app_metadata: { pode_financeiro: false } };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: null,
              }),
            }),
          }),
        }),
      } as any);

      await expect(requirePermission('pode_financeiro')).rejects.toThrow(
        'Access denied: pode_financeiro required',
      );
    });
  });

  describe('requireAdministrator', () => {
    it('keeps the legacy administrator profile authorized', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'administrador' } }) }),
          }),
        }),
      } as any);

      await expect(requireAdministrator()).resolves.toMatchObject({ id: 'user-123', perfil: 'administrador' });
    });

    it('honors an explicit RBAC denial for user administration', async () => {
      const user = { id: 'user-admin', app_metadata: { site_role: 'administrador' } };
      const effectiveClient = {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: user.id, pessoa_id: null, perfil: 'administrador', pode_administrar_usuarios: false },
              }),
            }),
          }),
        }),
        rpc: vi.fn().mockResolvedValue({ data: { pode_administrar_usuarios: false }, error: null }),
      };
      const accessClient = {
        rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
      };
      mockCreateClient
        .mockResolvedValueOnce(effectiveClient as any)
        .mockResolvedValueOnce(accessClient as any);

      await expect(requireAdministrator()).rejects.toThrow('Access denied: administrator required');
      expect(accessClient.rpc).toHaveBeenCalledWith('has_system_permission', {
        p_permission: 'pode_administrar_usuarios',
      });
    });

    it('allows a user granted user administration through effective RBAC', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'bibliotecario' } }) }),
          }),
        }),
        rpc: vi.fn().mockResolvedValueOnce({ data: { pode_administrar_usuarios: true }, error: null }),
      } as any);

      await expect(requireAdministrator()).resolves.toMatchObject({
        id: 'user-123',
        perfil: 'bibliotecario',
        pode_administrar_usuarios: true,
      });
    });

    it('denies a user without the administration permission', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'bibliotecario' } }) }),
          }),
        }),
        rpc: vi.fn().mockResolvedValueOnce({ data: { pode_administrar_usuarios: false }, error: null }),
      } as any);

      await expect(requireAdministrator()).rejects.toThrow('Access denied: administrator required');
    });
  });

  describe('checkPermission', () => {
    it('returns false when user is not authenticated', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: null },
          }),
        },
      } as any);

      const result = await checkPermission('pode_escalas');
      expect(result).toBe(false);
    });

    it('returns true when permission is granted', async () => {
      const mockUser = { id: 'user-123', app_metadata: { pode_escalas: true } };
      const mockPerms = {
        id: 'user-123',
        pessoa_id: null,
        perfil: 'admin',
        pode_escalas: true,
        pode_biblioteca: true,
        pode_livraria: true,
        pode_financeiro: true,
        pode_pessoas: true,
        pode_publicar: true,
        pode_mediunidade: true,
        pode_atendimento: true,
        pode_apse: true,
      };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: mockPerms,
              }),
            }),
          }),
        }),
      } as any);

      const result = await checkPermission('pode_escalas');
      expect(result).toBe(true);
    });

    it('returns false when permission is explicitly denied', async () => {
      const mockUser = { id: 'user-123', app_metadata: { pode_escalas: false } };
      const mockPerms = {
        id: 'user-123',
        pessoa_id: null,
        perfil: 'user',
        pode_escalas: false,
        pode_biblioteca: false,
        pode_livraria: false,
        pode_financeiro: false,
        pode_pessoas: false,
        pode_publicar: false,
        pode_mediunidade: false,
        pode_atendimento: false,
        pode_apse: false,
      };

      mockCreateClient.mockResolvedValueOnce({
        auth: {
          getUser: vi.fn().mockResolvedValueOnce({
            data: { user: mockUser },
          }),
        },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({
                data: mockPerms,
              }),
            }),
          }),
        }),
      } as any);

      const result = await checkPermission('pode_escalas');
      expect(result).toBe(false);
    });

    it('honors an explicit RBAC denial for the administrator profile', async () => {
      const user = { id: 'user-admin', app_metadata: { site_role: 'administrador' } };
      const permissions = {
        id: user.id,
        pessoa_id: null,
        perfil: 'administrador',
        pode_atendimento: false,
      };
      const effectiveClient = {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: permissions }),
            }),
          }),
        }),
        rpc: vi.fn().mockResolvedValue({ data: { pode_atendimento: false }, error: null }),
      };
      const accessClient = {
        rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
      };
      mockCreateClient
        .mockResolvedValueOnce(effectiveClient as any)
        .mockResolvedValueOnce(accessClient as any);

      await expect(checkPermission('pode_atendimento')).resolves.toBe(false);
      expect(accessClient.rpc).toHaveBeenCalledWith('has_system_permission', {
        p_permission: 'pode_atendimento',
      });
    });

    it('keeps legacy administrator access when the RBAC RPC is unavailable', async () => {
      const user = { id: 'user-admin', app_metadata: { site_role: 'administrador' } };
      const effectiveClient = {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: user.id, pessoa_id: null, perfil: 'administrador', pode_atendimento: false },
              }),
            }),
          }),
        }),
        rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'function missing' } }),
      };
      const accessClient = {
        rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'function missing' } }),
      };
      mockCreateClient
        .mockResolvedValueOnce(effectiveClient as any)
        .mockResolvedValueOnce(accessClient as any);

      await expect(checkPermission('pode_atendimento')).resolves.toBe(true);
    });
  });

  describe('checkModuleAccess', () => {
    it('allows a permission granted by normalized RBAC', async () => {
      mockCreateClient
        .mockResolvedValueOnce({
          auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
          from: vi.fn().mockReturnValueOnce({
            select: vi.fn().mockReturnValueOnce({
              eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'leitor', pode_biblioteca: false } }) }),
            }),
          }),
        } as any)
        .mockResolvedValueOnce({ rpc: vi.fn().mockResolvedValueOnce({ data: true, error: null }) } as any);

      await expect(checkModuleAccess('pode_biblioteca')).resolves.toBe(true);
    });

    it('allows an authorized module profile without the boolean flag', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'secretaria', pode_pessoas: false } }),
            }),
          }),
        }),
      } as any);

      await expect(checkModuleAccess('pode_pessoas', ['diretoria', 'secretaria'])).resolves.toBe(true);
    });

    it('honors an explicit RBAC denial over a legacy module profile', async () => {
      mockCreateClient
        .mockResolvedValueOnce({
          auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
          from: vi.fn().mockReturnValueOnce({
            select: vi.fn().mockReturnValueOnce({
              eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'secretaria', pode_pessoas: true } }) }),
            }),
          }),
          rpc: vi.fn().mockResolvedValueOnce({ data: { pode_pessoas: false }, error: null }),
        } as any)
        .mockResolvedValueOnce({ rpc: vi.fn().mockResolvedValueOnce({ data: false, error: null }) } as any);

      await expect(checkModuleAccess('pode_pessoas', ['diretoria', 'secretaria'])).resolves.toBe(false);
    });

    it('denies an unrelated profile without the boolean flag', async () => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'voluntario', pode_pessoas: false } }),
            }),
          }),
        }),
      } as any);

      await expect(checkModuleAccess('pode_pessoas', ['diretoria', 'secretaria'])).resolves.toBe(false);
    });
  });

  describe('requireModuleAccess', () => {
    const mockModuleUser = (permissions: Record<string, unknown>) => {
      mockCreateClient.mockResolvedValueOnce({
        auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
        from: vi.fn().mockReturnValueOnce({
          select: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: permissions }) }),
          }),
        }),
      } as any);
    };

    it('allows the module profile without a permission flag', async () => {
      mockModuleUser({ id: 'user-123', perfil: 'bibliotecario', pode_biblioteca: false });

      await expect(requireModuleAccess('pode_biblioteca', ['bibliotecario'])).resolves.toMatchObject({ perfil: 'bibliotecario' });
    });

    it('rejects an explicit RBAC denial over a legacy module profile', async () => {
      mockCreateClient
        .mockResolvedValueOnce({
          auth: { getUser: vi.fn().mockResolvedValueOnce({ data: { user: { id: 'user-123', app_metadata: {} } } }) },
          from: vi.fn().mockReturnValueOnce({
            select: vi.fn().mockReturnValueOnce({
              eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: 'user-123', perfil: 'bibliotecario', pode_biblioteca: true } }) }),
            }),
          }),
          rpc: vi.fn().mockResolvedValueOnce({ data: { pode_biblioteca: false }, error: null }),
        } as any)
        .mockResolvedValueOnce({ rpc: vi.fn().mockResolvedValueOnce({ data: false, error: null }) } as any);

      await expect(requireModuleAccess('pode_biblioteca', ['bibliotecario'])).rejects.toThrow('Access denied');
    });

    it('allows an explicit module permission', async () => {
      mockModuleUser({ id: 'user-123', perfil: 'financeiro', pode_biblioteca: true });

      await expect(requireModuleAccess('pode_biblioteca', ['bibliotecario'])).resolves.toMatchObject({ pode_biblioteca: true });
    });

    it('denies a signed-in user without the profile or permission', async () => {
      mockModuleUser({ id: 'user-123', perfil: 'leitor', pode_biblioteca: false });

      await expect(requireModuleAccess('pode_biblioteca', ['bibliotecario'])).rejects.toThrow('Access denied');
    });
  });
});
