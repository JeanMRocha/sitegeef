import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess, getAcquisitionOrders } = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  getAcquisitionOrders: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));
vi.mock('@/app/admin/biblioteca/aquisicoes/actions', () => ({
  createAcquisitionOrder: vi.fn(),
  addAcquisitionOrderItem: vi.fn(),
  getAcquisitionOrders,
  receiveAcquisitionOrderItem: vi.fn(),
  registerAcquisitionQuote: vi.fn(),
  saveMinimumAcquisitionQuotes: vi.fn(),
  selectAcquisitionQuote: vi.fn(),
  transitionAcquisitionOrder: vi.fn(),
}));

import BibliotecaAquisicoesPage from '@/app/admin/biblioteca/aquisicoes/page';

function elementsOfType(node: unknown, type: string): Array<{ props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap((item) => elementsOfType(item, type));
  if (!('type' in node) || !('props' in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [
    ...(element.type === type ? [element] : []),
    ...elementsOfType(element.props.children, type),
  ];
}

describe('permissões da tela de aquisições da Biblioteca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('React', React);
    checkModuleAccess.mockImplementation(async (permission: string) => permission === 'pode_aprovar_aquisicoes_biblioteca');
    getAcquisitionOrders.mockResolvedValue({
      suppliers: [{ id: 'supplier-1', nome: 'Fornecedor QA' }],
      works: [{ id: 'work-1', titulo: 'Obra QA', isbn: null }],
      minimumQuotes: 2,
      approvalTiers: [],
      orders: [{
        id: 'order-1',
        numero: 'AQ-0001',
        status: 'solicitado',
        criado_em: '2026-12-22T12:00:00Z',
        observacao: null,
        biblioteca_fornecedores: { nome: 'Fornecedor QA' },
        biblioteca_itens_pedido_aquisicao: [{
          id: 'item-1', quantidade_solicitada: 1, quantidade_recebida: 0,
          preco_unitario: 10, obras: { titulo: 'Obra QA' },
        }],
        biblioteca_cotacoes_aquisicao: [{
          id: 'quote-1', validade: null, frete: 0, selecionada: false,
          biblioteca_fornecedores: { nome: 'Fornecedor QA' },
          biblioteca_itens_cotacao_aquisicao: [{ item_pedido_id: 'item-1', preco_unitario: 10 }],
        }],
        biblioteca_pedido_aquisicao_eventos: [],
      }],
    });
  });

  it('oculta escrita para consulta e mantém aprovação somente com a permissão própria', async () => {
    const page = await BibliotecaAquisicoesPage();
    const forms = elementsOfType(page, 'form');
    const buttons = elementsOfType(page, 'button').map(({ props }) => String(props.children));

    expect(checkModuleAccess).toHaveBeenCalledWith('pode_biblioteca_operar', ['bibliotecario']);
    expect(forms).toHaveLength(1);
    expect(buttons.some((button) => button.startsWith('Aprovar pedido'))).toBe(true);
    expect(buttons).not.toContain('Salvar regra');
    expect(buttons).not.toContain('Registrar recebimento');
    expect(buttons).not.toContain('Selecionar proposta');
    expect(buttons).not.toContain('Registrar cotação');
    expect(buttons).not.toContain('Enviar para aprovação');
    expect(buttons).not.toContain('Confirmar cancelamento');
  });
});
