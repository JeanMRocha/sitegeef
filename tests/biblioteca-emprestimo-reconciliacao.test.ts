import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess: mocks.requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('next/cache', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/cache')>()), revalidatePath: mocks.revalidatePath }));

import { abrirReconciliacaoEmprestimo, resolverReconciliacaoEmprestimo } from '@/app/admin/biblioteca/emprestimos/actions';

describe('ações da reconciliação do histórico de empréstimo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireModuleAccess.mockResolvedValue({ id: 'operator-1' });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.createClient.mockResolvedValue({ rpc: mocks.rpc });
  });

  it('abre uma divergência por RPC protegido e invalida a página do empréstimo', async () => {
    const result = await abrirReconciliacaoEmprestimo({
      emprestimoId: 'loan-1', categoria: 'data_retirada', resumo: 'Conferir data histórica', detalhes: 'Comparar com comprovante arquivado.',
    });
    expect(result).toEqual({ success: true });
    expect(mocks.requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(mocks.rpc).toHaveBeenCalledWith('biblioteca_abrir_reconciliacao_emprestimo', {
      p_emprestimo_id: 'loan-1', p_categoria: 'data_retirada', p_resumo: 'Conferir data histórica', p_detalhes: 'Comparar com comprovante arquivado.',
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/biblioteca/emprestimos/loan-1');
  });

  it('encerra uma divergência por RPC protegido', async () => {
    const result = await resolverReconciliacaoEmprestimo({
      emprestimoId: 'loan-1', reconciliacaoId: 'case-1', resolucao: 'Comprovante conferido; registro está correto.',
    });
    expect(result).toEqual({ success: true });
    expect(mocks.rpc).toHaveBeenCalledWith('biblioteca_resolver_reconciliacao_emprestimo', {
      p_reconciliacao_id: 'case-1', p_resolucao: 'Comprovante conferido; registro está correto.',
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/admin/biblioteca/emprestimos/loan-1');
  });

  it('não invalida nem declara sucesso quando o banco recusa a operação', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '23514' } });
    const result = await abrirReconciliacaoEmprestimo({
      emprestimoId: 'loan-1', categoria: 'dados_historicos', resumo: 'Conferir registro histórico', detalhes: 'Registro precisa de prova documental.',
    });
    expect(result).toEqual({ success: false });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it('exige permissão de operação antes de chamar o banco', async () => {
    mocks.requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca_operar required'));
    await expect(resolverReconciliacaoEmprestimo({
      emprestimoId: 'loan-1', reconciliacaoId: 'case-1', resolucao: 'Comprovante conferido; registro está correto.',
    })).rejects.toThrow('Access denied');
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
