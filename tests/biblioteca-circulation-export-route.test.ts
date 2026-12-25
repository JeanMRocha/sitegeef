import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getBibliotecaCirculacaoLista } = vi.hoisted(() => ({ getBibliotecaCirculacaoLista: vi.fn() }));
vi.mock('@/app/admin/biblioteca/actions', () => ({ getBibliotecaCirculacaoLista }));

import { GET } from '@/app/api/admin/biblioteca/circulacao/route';

describe('exportação CSV da circulação detalhada', () => {
  beforeEach(() => vi.clearAllMocks());

  it('exporta todas as páginas com os filtros selecionados', async () => {
    getBibliotecaCirculacaoLista
      .mockResolvedValueOnce({
        loans: [{ data_retirada: '2026-12-01', prazo_devolucao: '2026-12-10', pessoas: { nome: 'Leitora QA' }, exemplares: { codigo: 'QA-1', obra: { titulo: 'Obra QA' } } }],
        total: 1001,
        page: 1,
        pageSize: 1000,
      })
      .mockResolvedValueOnce({ loans: [], total: 1001, page: 2, pageSize: 1000 });
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/circulacao?status=atrasados&busca=QA&from=2026-12-01'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('biblioteca-emprestimos-atrasados.csv');
    expect(body).toContain('Leitora QA');
    expect(getBibliotecaCirculacaoLista).toHaveBeenNthCalledWith(1, { status: 'atrasados', busca: 'QA', from: '2026-12-01', to: undefined, page: 1, pageSize: 1000 });
    expect(getBibliotecaCirculacaoLista).toHaveBeenNthCalledWith(2, { status: 'atrasados', busca: 'QA', from: '2026-12-01', to: undefined, page: 2, pageSize: 1000 });
  });

  it('não expõe dados para perfis sem acesso à Biblioteca', async () => {
    getBibliotecaCirculacaoLista.mockRejectedValue(new Error('Access denied'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/circulacao'));
    expect(response.status).toBe(403);
    expect(getBibliotecaCirculacaoLista).toHaveBeenCalledOnce();
  });
});
