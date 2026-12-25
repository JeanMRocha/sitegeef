import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess, createClient, rpc } = vi.hoisted(() => ({
  requireModuleAccess: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));

import { GET } from '@/app/api/admin/biblioteca/seriados/desempenho/route';

describe('exportação da pontualidade de periódicos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockResolvedValue(undefined);
    rpc.mockResolvedValue({ data: [{ fornecedor: '=FORNECEDOR', assinaturas: 2, fasciculos_esperados: 3, recebidos: 1, pendentes: 2, atrasados: 1, taxa_recebimento: 33.3, atraso_medio_dias: 2, atraso_mediano_dias: 2 }], error: null });
    createClient.mockResolvedValue({ rpc });
  });

  it('retorna CSV seguro e passa o período selecionado ao banco', async () => {
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/seriados/desempenho?inicio=2026-01-01&fim=2026-12-31'));
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(body).toContain("'=FORNECEDOR");
    expect(rpc).toHaveBeenCalledWith('biblioteca_seriado_desempenho_fornecedor', { p_data_inicio: '2026-01-01', p_data_fim: '2026-12-31' });
  });

  it('recusa período inválido antes da consulta', async () => {
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/seriados/desempenho?inicio=2026-12-31&fim=2026-01-01'));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('exige permissão da Biblioteca antes de exportar', async () => {
    requireModuleAccess.mockRejectedValue(new Error('Access denied: pode_biblioteca_consultar required'));
    const response = await GET(new Request('http://localhost/api/admin/biblioteca/seriados/desempenho'));
    expect(response.status).toBe(403);
    expect(requireModuleAccess).toHaveBeenCalledWith('pode_biblioteca_consultar', ['bibliotecario']);
    expect(createClient).not.toHaveBeenCalled();
  });
});
