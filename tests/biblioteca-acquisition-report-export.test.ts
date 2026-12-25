import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getAcquisitionReport } = vi.hoisted(() => ({ getAcquisitionReport: vi.fn() }));
vi.mock('@/app/admin/biblioteca/aquisicoes/actions', () => ({ getAcquisitionReport }));

import { GET } from '@/app/api/admin/biblioteca/aquisicoes/relatorio/route';

describe('exportação do relatório de aquisições', () => {
  beforeEach(() => vi.resetAllMocks());

  it('exporta filtros e neutraliza fórmulas de planilha em valores do fornecedor', async () => {
    getAcquisitionReport.mockResolvedValue({
      suppliers: [],
      orders: [{
        numero: 'BA-2026-001', status: 'aprovado', criado_em: '2026-12-22T12:00:00Z',
        biblioteca_fornecedores: { nome: '=1+1' },
        biblioteca_itens_pedido_aquisicao: [{ quantidade_solicitada: 2, quantidade_recebida: 1, preco_unitario: 12.5 }],
        biblioteca_cotacoes_aquisicao: [{ selecionada: true, frete: 3 }],
      }],
    });
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/aquisicoes/relatorio?from=2026-12-01&status=aprovado'));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(getAcquisitionReport).toHaveBeenCalledWith({ from: '2026-12-01', to: undefined, status: 'aprovado', supplierId: undefined });
    expect(csv).toContain("\"'=1+1\"");
    expect(csv).toContain('28.00');
  });

  it('não exporta dados se a permissão da Biblioteca falhar', async () => {
    getAcquisitionReport.mockRejectedValue(new Error('Access denied'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/aquisicoes/relatorio'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'Não foi possível exportar o relatório de aquisições.' });
  });

  it('recusa CSV acima do teto de célula/bytes', async () => {
    getAcquisitionReport.mockResolvedValue({
      suppliers: [],
      orders: [{ numero: 'BA-1', status: 'aprovado', criado_em: '2026-12-22', biblioteca_fornecedores: { nome: 'x'.repeat(1_000_001) }, biblioteca_itens_pedido_aquisicao: [], biblioteca_cotacoes_aquisicao: [] }],
    });
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/aquisicoes/relatorio'));
    expect(response.status).toBe(413);
  });
});
