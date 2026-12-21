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

import { createExemplar, createObra, deleteExemplar, toggleObraStatus, updateExemplar, updateObra } from '@/app/admin/biblioteca/actions';
import { createEmprestimo, devolverEmprestimo, updateEmprestimo } from '@/app/admin/biblioteca/emprestimos/actions';
import { cancelarReserva, confirmarReserva, createReserva } from '@/app/admin/biblioteca/reservas/actions';
import { createProduto, registrarMovimento, toggleProdutoStatus, updateProduto } from '@/app/admin/livraria/actions';

describe('proteção de Server Actions de biblioteca e livraria', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied'));
  });

  it.each([
    ['criação de obra', () => createObra({ titulo: 'Livro QA' })],
    ['edição de obra', () => updateObra('book-id', { titulo: 'Livro QA' })],
    ['mudança de estado da obra', () => toggleObraStatus('book-id', false)],
    ['criação de exemplar', () => createExemplar({ obra_id: 'book-id', codigo: 'QA-1' })],
    ['edição de exemplar', () => updateExemplar('copy-id', { situacao: 'danificado' })],
    ['exclusão de exemplar', () => deleteExemplar('copy-id')],
    ['criação de empréstimo', () => createEmprestimo({ exemplar_id: 'copy-id', pessoa_id: 'person-id', prazo_devolucao: '2026-12-30' })],
    ['edição de empréstimo', () => updateEmprestimo('loan-id', { observacao: 'QA' })],
    ['devolução de empréstimo', () => devolverEmprestimo('loan-id')],
    ['criação de reserva', () => createReserva({ pessoa_id: 'person-id', obra_id: 'book-id' })],
    ['cancelamento de reserva', () => cancelarReserva('reservation-id')],
    ['confirmação de reserva', () => confirmarReserva('reservation-id', 'copy-id')],
    ['criação de produto', () => createProduto({ titulo: 'Livro QA' })],
    ['edição de produto', () => updateProduto('product-id', { titulo: 'Livro QA' })],
    ['mudança de estado do produto', () => toggleProdutoStatus('product-id', false)],
    ['registro de movimento', () => registrarMovimento({ produto_id: 'product-id', tipo: 'venda', quantidade: 1 })],
  ])('interrompe %s antes de acessar os dados', async (_name, action) => {
    await expect(action()).rejects.toThrow('Access denied');

    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });
});
