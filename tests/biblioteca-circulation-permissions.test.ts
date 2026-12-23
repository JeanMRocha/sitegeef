import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { checkModuleAccess, getEmprestimos, getHistoricoEmprestimos, getReservas, getReservaById, getExemplaresdisponiveisParaReserva } = vi.hoisted(() => ({
  checkModuleAccess: vi.fn(),
  getEmprestimos: vi.fn(),
  getHistoricoEmprestimos: vi.fn(),
  getReservas: vi.fn(),
  getReservaById: vi.fn(),
  getExemplaresdisponiveisParaReserva: vi.fn(),
}));

vi.mock('@/lib/auth/permissions', () => ({ checkModuleAccess }));
vi.mock('@/app/admin/biblioteca/emprestimos/actions', () => ({ getEmprestimos, getHistoricoEmprestimos }));
vi.mock('@/app/admin/biblioteca/reservas/actions', () => ({ getReservas, getReservaById, getExemplaresdisponiveisParaReserva }));

import EmprestimosPage from '@/app/admin/biblioteca/emprestimos/page';
import ReservasPage from '@/app/admin/biblioteca/reservas/page';
import ReservaDetailPage from '@/app/admin/biblioteca/reservas/[id]/page';

function elements(node: unknown): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!('type' in node) || !('props' in node)) return [];
  const element = node as { type: unknown; props: Record<string, unknown> };
  return [element, ...elements(element.props.children)];
}

async function resolveSuspense(page: React.ReactElement) {
  const content = page.props.children as React.ReactElement;
  return content.type(content.props as never);
}

describe('permissões visíveis de circulação e reservas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('React', React);
    getEmprestimos.mockResolvedValue({ emprestimos: [], total: 0, pageSize: 20 });
    getHistoricoEmprestimos.mockResolvedValue({ historico: [], total: 0, pageSize: 20 });
    getReservas.mockResolvedValue({ reservas: [], total: 0, pageSize: 20 });
    getExemplaresdisponiveisParaReserva.mockResolvedValue([]);
  });

  it('mantém leitura sem oferecer iniciar empréstimo nem devolução rápida', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const page = await EmprestimosPage({ searchParams: Promise.resolve({ view: 'ativos' }) });
    const tree = elements(await resolveSuspense(page));
    const hrefs = tree.map(({ props }) => props.href).filter((href): href is string => typeof href === 'string');

    expect(hrefs).not.toContain('/admin/biblioteca/emprestimos/novo');
    expect(hrefs).not.toContain('/admin/biblioteca/devolucao-rapida');
    expect(tree.some(({ props }) => props.children === 'Empréstimos')).toBe(true);
  });

  it('mantém leitura de reservas sem oferecer criação', async () => {
    checkModuleAccess.mockResolvedValue(false);
    const page = await ReservasPage({ searchParams: Promise.resolve({}) });
    const tree = elements(await resolveSuspense(page));
    const hrefs = tree.map(({ props }) => props.href).filter((href): href is string => typeof href === 'string');

    expect(hrefs).not.toContain('/admin/biblioteca/reservas/nova');
    expect(tree.some(({ props }) => props.children === 'Reservas')).toBe(true);
  });

  it('mostra reservas confirmadas como aguardando retirada e oferece o fluxo de empréstimo', async () => {
    const reservationId = '11111111-1111-4111-8111-111111111111';
    checkModuleAccess.mockResolvedValue(true);
    getReservas.mockResolvedValue({
      reservas: [{ id: reservationId, posicao_fila: 1, criado_em: '2026-12-22T12:00:00Z', status: 'confirmado', pessoas: { nome: 'Leitora QA' }, obras: { titulo: 'Obra reservada' } }],
      total: 1,
      pageSize: 20,
    });
    const list = await ReservasPage({ searchParams: Promise.resolve({}) });
    const listTree = elements(await resolveSuspense(list));
    expect(listTree.some(({ props }) => props.children === 'Aguardando retirada')).toBe(true);

    getReservaById.mockResolvedValue({
      id: reservationId,
      status: 'confirmado',
      exemplar_id: '22222222-2222-4222-8222-222222222222',
      obra_id: '33333333-3333-4333-8333-333333333333',
      posicao_fila: 1,
      criado_em: '2026-12-22T12:00:00Z',
      pessoas: { nome: 'Leitora QA' },
      obras: { titulo: 'Obra reservada', autor: null },
      exemplares: { codigo: 'QA-RESERVA-001' },
    });
    const detail = await ReservaDetailPage({ params: Promise.resolve({ id: reservationId }) });
    const detailTree = elements(await resolveSuspense(detail));
    const hrefs = detailTree.map(({ props }) => props.href).filter((href): href is string => typeof href === 'string');
    expect(hrefs).toContain(`/admin/biblioteca/emprestimos/novo?reserva_id=${reservationId}`);
    expect(detailTree.some(({ props }) => props.children === 'Registrar retirada e criar empréstimo')).toBe(true);
  });
});
