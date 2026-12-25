import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getInventarioParaExportacao } = vi.hoisted(() => ({ getInventarioParaExportacao: vi.fn() }));
vi.mock('@/app/admin/biblioteca/inventarios/actions', () => ({ getInventarioParaExportacao }));

import { GET } from '@/app/api/admin/biblioteca/inventarios/[id]/exportar/route';

describe('exportação CSV de reconciliação do inventário', () => {
  beforeEach(() => vi.clearAllMocks());

  it('exporta o inventário e seus resultados com UTF-8 e neutraliza fórmulas', async () => {
    getInventarioParaExportacao.mockResolvedValue({
      inventario: { id: 'session', titulo: 'QA inventário', iniciado_em: '2026-12-21T12:00:00Z', estado: 'concluido', localizacao_id: null, assunto_id: null },
      itens: [{ id: 'item', codigo: '=1+1', resultado: 'extra', localizado_em: null, observacao: 'fora do snapshot', exemplares: null }],
    });
    const response = await GET(new Request('http://localhost/api/export'), { params: Promise.resolve({ id: 'session' }) });
    const bytes = new Uint8Array(await response.clone().arrayBuffer());
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(body).toContain("'=1+1");
    expect(body).toContain('fora do snapshot');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it('nega usuário sem permissão e trata inventário ausente', async () => {
    getInventarioParaExportacao.mockRejectedValueOnce(new Error('Access denied: pode_biblioteca required'));
    const denied = await GET(new Request('http://localhost/api/export'), { params: Promise.resolve({ id: 'x' }) });
    expect(denied.status).toBe(403);
    getInventarioParaExportacao.mockResolvedValueOnce(null);
    const missing = await GET(new Request('http://localhost/api/export'), { params: Promise.resolve({ id: 'x' }) });
    expect(missing.status).toBe(404);
  });
});
