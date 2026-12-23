import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient, rpc, revalidatePath } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/notificacoes/flash-notice', () => ({ buildFlashNoticeUrl: vi.fn() }));

import { registrarVisitaBiblioteca } from '@/app/admin/biblioteca/visitas/actions';

function form(key = '11111111-2222-4333-8444-555555555555') {
  const data = new FormData();
  data.set('data_visita', '2026-12-22');
  data.set('tipo', 'visitante');
  data.set('quantidade', '7');
  data.set('chave_idempotencia', key);
  return data;
}

describe('idempotência da contagem de visitas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpc.mockResolvedValue({ error: null });
    createClient.mockResolvedValue({ rpc });
  });

  it('valida e encaminha a chave ao RPC protegido', async () => {
    const result = await registrarVisitaBiblioteca(form());

    expect(result.success).toBe(true);
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(rpc).toHaveBeenCalledWith('biblioteca_registrar_visitas', expect.objectContaining({
      p_data: '2026-12-22',
      p_tipo: 'visitante',
      p_quantidade: 7,
      p_chave_idempotencia: '11111111-2222-4333-8444-555555555555',
    }));
  });

  it('rejeita chave ausente ou inválida sem chamar o banco', async () => {
    expect((await registrarVisitaBiblioteca(form(''))).success).toBe(false);
    expect((await registrarVisitaBiblioteca(form('not-a-uuid'))).success).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
