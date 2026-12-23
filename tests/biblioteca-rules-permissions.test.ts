import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess, getBibliotecaConfiguracoes, getBibliotecaDatasFechadas, getBibliotecaRegrasCirculacao, getBibliotecaTiposAssociacao, getCatalogReferences } = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  getBibliotecaConfiguracoes: vi.fn(),
  getBibliotecaDatasFechadas: vi.fn(),
  getBibliotecaRegrasCirculacao: vi.fn(),
  getBibliotecaTiposAssociacao: vi.fn(),
  getCatalogReferences: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));
vi.mock('@/app/admin/biblioteca/actions', () => ({
  addBibliotecaDataFechada: vi.fn(),
  getBibliotecaConfiguracoes,
  getBibliotecaDatasFechadas,
  getBibliotecaRegrasCirculacao,
  getBibliotecaTiposAssociacao,
  removeBibliotecaDataFechada: vi.fn(),
  removeBibliotecaRegraCirculacao: vi.fn(),
  saveBibliotecaConfiguracoes: vi.fn(),
  saveBibliotecaRegraCirculacao: vi.fn(),
}));
vi.mock('@/app/admin/biblioteca/cadastros/actions', () => ({ getCatalogReferences }));

import BibliotecaRegrasPage from '@/app/admin/biblioteca/regras/page';
import { BibliotecaConfigTabs } from '@/app/admin/biblioteca/regras/biblioteca-config-tabs';

function elements(node: unknown): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!('type' in node) || !('props' in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [element, ...elements(element.props.children)];
}

describe('permissões das regras da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('React', React);
    getBibliotecaConfiguracoes.mockResolvedValue({
      prazo_padrao_dias: 14, max_renovacoes: 1, limite_emprestimos_pessoa: 0,
      exige_associacao_ativa: false, multa_atraso_dia: 0, multa_atraso_maxima: 0,
      lembretes_email_ativos: false, lembrete_emprestimo_dias_antecedencia: 3,
      lembrete_associacao_dias_antecedencia: 7,
    });
    getBibliotecaDatasFechadas.mockResolvedValue([]);
    getBibliotecaRegrasCirculacao.mockResolvedValue([]);
    getBibliotecaTiposAssociacao.mockResolvedValue([]);
    getCatalogReferences.mockResolvedValue({ tipos_materiais: [], colecoes: [] });
  });

  it('mantém as regras legíveis e oculta gravações do perfil de consulta', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const tree = elements(await BibliotecaRegrasPage());
    const buttons = tree.filter(({ type }) => type === 'button');

    expect(tree.filter(({ type }) => type === 'form')).toHaveLength(3);
    expect(buttons).toHaveLength(0);
    expect(tree.some(({ props }) => props.children === 'Consulta somente. Alterações exigem permissão de operação da Biblioteca.')).toBe(true);
    const tabs = tree.find(({ type }) => type === BibliotecaConfigTabs);
    expect(tabs?.props.tabs).toEqual([
      { id: 'circulacao', label: 'Circulação' },
      { id: 'multas', label: 'Multas' },
      { id: 'lembretes', label: 'Lembretes' },
      { id: 'regras-especificas', label: 'Regras por associação e acervo' },
      { id: 'fechamentos', label: 'Calendário de fechamentos' },
    ]);
    expect(tree.some(({ props }) => props.href === '/admin/biblioteca/associados/tipos')).toBe(true);
    expect(tree.some(({ props }) => props.href === '/admin/financeiro/configuracoes/biblioteca')).toBe(true);
  });

  it('mostra gravações de regras somente ao perfil operador', async () => {
    checkModuleAccess.mockResolvedValue(true);
    const tree = elements(await BibliotecaRegrasPage());
    const buttons = tree.filter(({ type }) => type === 'button').map(({ props }) => props.children);

    expect(tree.filter(({ type }) => type === 'form')).toHaveLength(5);
    expect(buttons).toContain('Salvar circulação');
    expect(buttons).toContain('Salvar multas');
    expect(buttons).toContain('Salvar lembretes');
    expect(buttons).toContain('Adicionar regra');
    expect(buttons).toContain('Adicionar fechamento');
  });
});
