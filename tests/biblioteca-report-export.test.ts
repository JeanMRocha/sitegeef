import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio } = vi.hoisted(() => ({
  getBibliotecaEmprestimosParaExportacao: vi.fn(),
  getBibliotecaRelatorio: vi.fn(),
}));

vi.mock('@/app/admin/biblioteca/actions', () => ({
  getBibliotecaEmprestimosParaExportacao,
  getBibliotecaRelatorio,
}));

import { GET } from '@/app/api/admin/biblioteca/relatorios/route';

describe('exportação CSV dos relatórios da Biblioteca', () => {
  beforeEach(() => vi.clearAllMocks());

  it('exporta empréstimos completos com escape de CSV e neutralização de fórmulas', async () => {
    getBibliotecaRelatorio.mockResolvedValue({
      obrasAtivas: 1,
      exemplaresTotal: 1,
      exemplaresDisponiveis: 0,
      exemplaresEmprestados: 1,
      emprestimosAbertosCount: 1,
      emprestimosAtrasadosCount: 1,
      reservasAguardando: 0,
      associadosAtivos: 1,
      multasPendentes: 0,
    });
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([{
      data_retirada: '2026-11-20',
      prazo_devolucao: '2026-12-01',
      pessoas: { nome: 'Leitor QA' },
      exemplares: { codigo: 'A,"B', obra: { titulo: '=1+1' } },
    }]);

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios'));
    const bytes = new Uint8Array(await response.clone().arrayBuffer());
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(body).toContain('"\'=1+1","A,""B","2026-11-20","Leitor QA"');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(getBibliotecaEmprestimosParaExportacao).toHaveBeenCalledOnce();
  });

  it('aplica o período escolhido ao relatório e à exportação', async () => {
    getBibliotecaRelatorio.mockResolvedValue({});
    getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);

    await GET(new Request('http://localhost/api/admin/biblioteca/relatorios?from=2026-11-01&to=2026-11-30'));

    expect(getBibliotecaRelatorio).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-11-30' });
    expect(getBibliotecaEmprestimosParaExportacao).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('bloqueia a exportação quando a autorização do módulo falha', async () => {
    getBibliotecaRelatorio.mockRejectedValue(new Error('Access denied'));

    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios'));

    expect(response.status).toBe(403);
    expect(getBibliotecaEmprestimosParaExportacao).toHaveBeenCalledOnce();
  });
});
