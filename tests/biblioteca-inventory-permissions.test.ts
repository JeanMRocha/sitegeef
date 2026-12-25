import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess, iniciarInventario, listarInventarios, getInventario, getCatalogReferences, getSituacoesExemplares } = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  iniciarInventario: vi.fn(),
  listarInventarios: vi.fn(),
  getInventario: vi.fn(),
  getCatalogReferences: vi.fn(),
  getSituacoesExemplares: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));
vi.mock('@/app/admin/biblioteca/inventarios/actions', () => ({ iniciarInventario, listarInventarios, getInventario, registrarCodigo: vi.fn(), encerrarInventario: vi.fn() }));
vi.mock('@/app/admin/biblioteca/cadastros/actions', () => ({ getCatalogReferences }));
vi.mock('@/app/admin/biblioteca/situacoes/actions', () => ({ getSituacoesExemplares }));

import InventariosPage from '@/app/admin/biblioteca/inventarios/page';
import InventarioDetailPage from '@/app/admin/biblioteca/inventarios/[id]/page';

function elements(node: unknown): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!('type' in node) || !('props' in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [element, ...elements(element.props.children)];
}

describe('permissões de inventário da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('React', React);
    listarInventarios.mockResolvedValue({ inventarios: [], total: 0, page: 1, pageSize: 20 });
    getInventario.mockResolvedValue({
      inventario: { id: 'inventory-1', titulo: 'Inventário QA', estado: 'em_andamento', total_snapshot: 2, localizacao_id: null, assunto_id: null, situacao_exemplar: null },
      itens: [],
    });
    getCatalogReferences.mockResolvedValue({ localizacoes: [], assuntos: [] });
    getSituacoesExemplares.mockResolvedValue([]);
  });

  it('mantém histórico consultável sem expor criação, leitura ou encerramento', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const history = elements(await InventariosPage({ searchParams: Promise.resolve({}) }));
    const detail = elements(await InventarioDetailPage({ params: Promise.resolve({ id: 'inventory-1' }) }));

    expect(history.some(({ props }) => props.children === 'Histórico')).toBe(true);
    expect(history.some(({ props }) => props.children === 'Criar snapshot e começar')).toBe(false);
    expect(detail.filter(({ type }) => type === 'form')).toHaveLength(0);
    expect(detail.some(({ props }) => props.children === 'Leitura e encerramento da sessão exigem permissão de operação da Biblioteca.')).toBe(true);
  });
});
