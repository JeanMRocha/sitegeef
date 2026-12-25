import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess, getSeriados, getSerialFrequencies } = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  getSeriados: vi.fn(),
  getSerialFrequencies: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));
vi.mock('@/app/admin/biblioteca/seriados/actions', () => ({
  cancelSerialIssue: vi.fn(), closeSerialSubscription: vi.fn(), createSerialSubscription: vi.fn(),
  generateSerialIssues: vi.fn(), getSeriados, receiveSerialIssue: vi.fn(), updateSerialSubscription: vi.fn(),
}));
vi.mock('@/app/admin/biblioteca/seriados/frequencias/actions', () => ({
  createSerialFrequency: vi.fn(), getSerialFrequencies, setSerialFrequencyActive: vi.fn(), updateSerialFrequency: vi.fn(),
}));

import SeriadosPage from '@/app/admin/biblioteca/seriados/page';
import SerialFrequenciesPage from '@/app/admin/biblioteca/seriados/frequencias/page';

function elements(node: unknown): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!('type' in node) || !('props' in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [element, ...elements(element.props.children)];
}

describe('permissões de assinaturas e periodicidades de periódicos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('React', React);
    getSeriados.mockResolvedValue({ subscriptions: [], issues: [], works: [], events: [], report: [], suppliers: [], supplierCatalog: [], frequencies: [] });
    getSerialFrequencies.mockResolvedValue([]);
  });

  it('mantém relatórios consultáveis sem formulários de operação', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const subscriptions = elements(await SeriadosPage({ searchParams: Promise.resolve({}) }));
    const frequencies = elements(await SerialFrequenciesPage());

    expect(subscriptions.filter(({ type, props }) => type === 'form' && props.method !== 'get')).toHaveLength(0);
    expect(subscriptions.some(({ props }) => props.children === 'Criar assinatura e previsões')).toBe(false);
    expect(frequencies.filter(({ type, props }) => type === 'form' && props.method !== 'get')).toHaveLength(0);
    expect(frequencies.some(({ props }) => props.children === 'Adicionar')).toBe(false);
  });

  it('exibe criação de assinatura e periodicidade aos operadores', async () => {
    checkModuleAccess.mockResolvedValue(true);
    const subscriptions = elements(await SeriadosPage({ searchParams: Promise.resolve({}) }));
    const frequencies = elements(await SerialFrequenciesPage());

    expect(subscriptions.some(({ props }) => props.children === 'Criar assinatura e previsões')).toBe(true);
    expect(frequencies.some(({ props }) => props.children === 'Adicionar')).toBe(true);
  });
});
