import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requireModuleAccess } = vi.hoisted(() => ({ requireModuleAccess: vi.fn() }));
vi.mock('@/lib/auth/permissions', () => ({ requireModuleAccess }));

import { POST as importarBibliografia } from '@/app/api/admin/biblioteca/catalogo/importar/route';
import { POST as importarExemplares } from '@/app/api/admin/biblioteca/exemplares/importar/route';
import { POST as carregarDocumento } from '@/app/api/admin/biblioteca/acervo-digital/route';
import { PATCH as atualizarDocumento, DELETE as excluirDocumento } from '@/app/api/admin/biblioteca/acervo-digital/[id]/route';
import { GET as exportarMarc } from '@/app/api/admin/biblioteca/catalogo/exportar-marc/route';
import { GET as desempenhoSeriados } from '@/app/api/admin/biblioteca/seriados/desempenho/route';

const documentId = '11111111-1111-4111-8111-111111111111';

describe('RBAC das APIs do módulo Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireModuleAccess.mockRejectedValue(new Error('Access denied: RBAC permission required'));
  });

  it.each([
    ['importação bibliográfica', () => importarBibliografia(new Request('http://localhost/api/admin/biblioteca/catalogo/importar', { method: 'POST' })), 'pode_biblioteca_operar'],
    ['importação de exemplares', () => importarExemplares(new Request('http://localhost/api/admin/biblioteca/exemplares/importar', { method: 'POST' })), 'pode_biblioteca_operar'],
    ['upload digital', () => carregarDocumento(new Request('http://localhost/api/admin/biblioteca/acervo-digital', { method: 'POST' })), 'pode_biblioteca_operar'],
    ['publicação digital', () => atualizarDocumento(new Request('http://localhost/api/admin/biblioteca/acervo-digital/id', { method: 'PATCH' }), { params: Promise.resolve({ id: documentId }) }), 'pode_biblioteca_operar'],
    ['remoção digital', () => excluirDocumento(new Request('http://localhost/api/admin/biblioteca/acervo-digital/id', { method: 'DELETE' }), { params: Promise.resolve({ id: documentId }) }), 'pode_biblioteca_operar'],
    ['exportação MARC', () => exportarMarc(new Request('http://localhost/api/admin/biblioteca/catalogo/exportar-marc')), 'pode_biblioteca_consultar'],
    ['desempenho de periódicos', () => desempenhoSeriados(new Request('http://localhost/api/admin/biblioteca/seriados/desempenho')), 'pode_biblioteca_consultar'],
  ])('%s exige a permissão explícita correspondente', async (_label, request, permission) => {
    const response = await request();

    expect(response.status).toBe(403);
    expect(requireModuleAccess).toHaveBeenCalledWith(permission, ['bibliotecario']);
  });
});
