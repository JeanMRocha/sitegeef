import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createServiceRoleClient, createClient } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createServiceRoleClient: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/service-role', () => ({ createServiceRoleClient }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/lib/admin/cache', () => ({ invalidateAdminBibliotecaCache: vi.fn() }));
vi.mock('@/lib/areas/invalidate-user-area', () => ({ invalidateUserAreaCache: vi.fn() }));

import { createObra } from '@/app/admin/biblioteca/actions';
import { createEmprestimo } from '@/app/admin/biblioteca/emprestimos/actions';
import { createReserva } from '@/app/admin/biblioteca/reservas/actions';
import { createProduto, registrarMovimento } from '@/app/admin/livraria/actions';

describe('proteção de Server Actions de biblioteca e livraria', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it.each([
    ['criação de obra', () => createObra({ titulo: 'Livro QA' })],
    ['criação de empréstimo', () => createEmprestimo({ exemplar_id: 'copy-id', pessoa_id: 'person-id', prazo_devolucao: '2026-12-30' })],
    ['criação de reserva', () => createReserva({ pessoa_id: 'person-id', obra_id: 'book-id' })],
    ['criação de produto', () => createProduto({ titulo: 'Livro QA' })],
    ['registro de movimento', () => registrarMovimento({ produto_id: 'product-id', tipo: 'venda', quantidade: 1 })],
  ])('interrompe %s antes de acessar os dados', async (_name, action) => {
    await expect(action()).rejects.toThrow('Access denied');

    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });
});
