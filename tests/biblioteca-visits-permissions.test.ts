import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess, getBibliotecaResumoVisitas, submitBibliotecaVisita } = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  getBibliotecaResumoVisitas: vi.fn(),
  submitBibliotecaVisita: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));
vi.mock('@/app/admin/biblioteca/visitas/actions', () => ({
  getBibliotecaResumoVisitas,
  submitBibliotecaVisita,
}));

import BibliotecaVisitasPage from '@/app/admin/biblioteca/visitas/page';

function elements(node: unknown): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!('type' in node) || !('props' in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [element, ...elements(element.props.children)];
}

describe('permissões do contador de visitas da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('React', React);
    getBibliotecaResumoVisitas.mockResolvedValue([]);
  });

  it('permite consulta do resumo sem expor formulário de contagem', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const tree = elements(await BibliotecaVisitasPage({ searchParams: Promise.resolve({}) }));

    expect(tree.filter(({ type }) => type === 'form')).toHaveLength(1);
    expect(tree.some(({ props }) => props.children === 'Registrar')).toBe(false);
    expect(tree.some(({ props }) => props.children === 'Resumo do período')).toBe(true);
  });

  it('exibe o formulário de contagem para operação autorizada', async () => {
    checkModuleAccess.mockResolvedValue(true);
    const tree = elements(await BibliotecaVisitasPage({ searchParams: Promise.resolve({}) }));

    expect(tree.filter(({ type }) => type === 'form')).toHaveLength(2);
    expect(tree.some(({ props }) => props.children === 'Registrar')).toBe(true);
    const keyInput = tree.find(({ type, props }) => type === 'input' && props.name === 'chave_idempotencia');
    expect(keyInput?.props.value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });
});
