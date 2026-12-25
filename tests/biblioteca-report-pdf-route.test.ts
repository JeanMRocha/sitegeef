import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getBibliotecaEmprestimosParaExportacao: vi.fn(),
  getBibliotecaRelatorioAquisicoes: vi.fn(),
  getBibliotecaRelatorio: vi.fn(),
  getBibliotecaRelatorioAgregado: vi.fn(),
  getBibliotecaRelatorioAssociacao: vi.fn(),
  getBibliotecaRelatorioFinanceiro: vi.fn(),
  getBibliotecaRelatorioInventario: vi.fn(),
  getBibliotecaRelatorioSeriados: vi.fn(),
  getBibliotecaRelatorioTendencia: vi.fn(),
  getCatalogReferences: vi.fn(),
}));

vi.mock('@/app/admin/biblioteca/actions', () => ({
  getBibliotecaEmprestimosParaExportacao: mocks.getBibliotecaEmprestimosParaExportacao,
  getBibliotecaRelatorioAquisicoes: mocks.getBibliotecaRelatorioAquisicoes,
  getBibliotecaRelatorio: mocks.getBibliotecaRelatorio,
  getBibliotecaRelatorioAgregado: mocks.getBibliotecaRelatorioAgregado,
  getBibliotecaRelatorioAssociacao: mocks.getBibliotecaRelatorioAssociacao,
  getBibliotecaRelatorioFinanceiro: mocks.getBibliotecaRelatorioFinanceiro,
  getBibliotecaRelatorioInventario: mocks.getBibliotecaRelatorioInventario,
  getBibliotecaRelatorioSeriados: mocks.getBibliotecaRelatorioSeriados,
  getBibliotecaRelatorioTendencia: mocks.getBibliotecaRelatorioTendencia,
}));
vi.mock('@/app/admin/biblioteca/cadastros/actions', () => ({ getCatalogReferences: mocks.getCatalogReferences }));

import { GET } from '@/app/api/admin/biblioteca/relatorios/pdf/route';

describe('exportação PDF dos relatórios da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getBibliotecaRelatorio.mockResolvedValue({ geradoEm: '2026-12-23T12:00:00.000Z', obrasAtivas: 10, exemplaresTotal: 20 });
    mocks.getBibliotecaRelatorioAgregado.mockResolvedValue([]);
    mocks.getBibliotecaRelatorioTendencia.mockResolvedValue([]);
    mocks.getBibliotecaRelatorioAssociacao.mockResolvedValue([]);
    mocks.getBibliotecaRelatorioFinanceiro.mockResolvedValue({ multasGeradas: 0, valorMultasGeradas: 0, multasPendentes: 0, valorMultasPendentes: 0, recebimentos: 0, valorRecebido: 0 });
    mocks.getBibliotecaRelatorioInventario.mockResolvedValue([]);
    mocks.getBibliotecaRelatorioAquisicoes.mockResolvedValue([]);
    mocks.getBibliotecaRelatorioSeriados.mockResolvedValue([]);
    mocks.getBibliotecaEmprestimosParaExportacao.mockResolvedValue([]);
    mocks.getCatalogReferences.mockResolvedValue({ localizacoes: [], assuntos: [] });
  });

  it('gera anexo PDF privado usando os filtros solicitados', async () => {
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios/pdf?from=2026-12-01&datasets=acervo&metrics=obrasAtivas'));
    const bytes = new Uint8Array(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-disposition')).toContain('relatorio-biblioteca.pdf');
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(mocks.getBibliotecaRelatorio).toHaveBeenCalledWith({ from: '2026-12-01', to: undefined, locationId: undefined, subjectId: undefined });
  });

  it('inclui o conjunto agregado de inventário quando selecionado', async () => {
    mocks.getBibliotecaRelatorioInventario.mockResolvedValueOnce([{
      estado: 'concluido', sessoes: 1, exemplares_esperados: 4, localizados: 3,
      nao_localizados: 1, extras: 2, pendentes: 0,
    }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios/pdf?datasets=inventario&metrics='));
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(mocks.getBibliotecaRelatorioInventario).toHaveBeenCalledWith({ from: undefined, to: undefined, locationId: undefined, subjectId: undefined });
  });

  it('inclui o resumo de assinaturas e fascículos no PDF selecionado', async () => {
    mocks.getBibliotecaRelatorioSeriados.mockResolvedValueOnce([{
      fornecedor: 'Fornecedor QA', assinaturas: 1, fasciculos_esperados: 5, recebidos: 4,
      pendentes: 1, atrasados: 1, taxa_recebimento: 80, atraso_medio_dias: 3, atraso_mediano_dias: 3,
    }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios/pdf?datasets=seriados&metrics='));
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(mocks.getBibliotecaRelatorioSeriados).toHaveBeenCalledWith({ from: undefined, to: undefined, locationId: undefined, subjectId: undefined });
  });

  it('inclui no PDF somente os totais operacionais de aquisições selecionados', async () => {
    mocks.getBibliotecaRelatorioAquisicoes.mockResolvedValueOnce([{
      status: 'parcial', pedidos: 2, itens: 4, quantidade_solicitada: 12, quantidade_recebida: 8,
    }]);
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios/pdf?datasets=aquisicoes&metrics='));
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(mocks.getBibliotecaRelatorioAquisicoes).toHaveBeenCalledWith({ from: undefined, to: undefined, locationId: undefined, subjectId: undefined });
  });

  it('respeita a permissão da ação e responde 403', async () => {
    mocks.getBibliotecaRelatorio.mockRejectedValueOnce(new Error('Access denied: pode_biblioteca required'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios/pdf'));
    expect(response.status).toBe(403);
  });

  it('recusa arquivos acima do limite de linhas', async () => {
    mocks.getBibliotecaEmprestimosParaExportacao.mockResolvedValueOnce(Array.from({ length: 10_001 }, () => ({
      data_retirada: '2026-12-01', prazo_devolucao: '2027-01-01', pessoas: { nome: 'QA' }, exemplares: { codigo: 'QA', obra: { titulo: 'QA' } },
    })));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/relatorios/pdf?datasets=abertos'));
    expect(response.status).toBe(413);
  });
});
