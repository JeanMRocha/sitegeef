import { describe, expect, it } from 'vitest';
import {
  buildBibliotecaAcquisitionFinanceReport,
  validateBibliotecaAcquisitionFinancePeriod,
  type BibliotecaAcquisitionFinanceOrder,
} from '@/lib/financeiro/biblioteca-acquisition-report';

const orders: BibliotecaAcquisitionFinanceOrder[] = [
  {
    pedido_id: 'order-a', status: 'parcial', valor_aprovado: '30.00', valor_pago: '10.30', saldo: '19.70',
    pagamentos: [
      { id: 'pay-a1', valor: '10.10', data_pagamento: '2026-12-01', forma_pagamento: 'pix' },
      { id: 'pay-a2', valor: '0.20', data_pagamento: '2026-12-12', forma_pagamento: 'pix' },
    ],
  },
  {
    pedido_id: 'order-b', status: 'recebido', valor_aprovado: 20, valor_pago: 20, saldo: 0,
    pagamentos: [
      { id: 'pay-b1', valor: '20.00', data_pagamento: '2027-01-02', forma_pagamento: 'transferencia' },
    ],
  },
  {
    pedido_id: 'order-c', status: 'cancelado', valor_aprovado: 50, valor_pago: 5, saldo: 45,
    pagamentos: [{ id: 'pay-c1', valor: '5.00', data_pagamento: '2026-12-20', forma_pagamento: 'pix' }],
  },
];

describe('relatório financeiro de aquisições da Biblioteca', () => {
  it('soma valores em centavos e separa pagamentos por mês e forma', () => {
    const report = buildBibliotecaAcquisitionFinanceReport(orders);

    expect(report.paidAmountCents).toBe(3530);
    expect(report.approvedAmountCents).toBe(5000);
    expect(report.outstandingAmountCents).toBe(1970);
    expect(report.paidPaymentCount).toBe(4);
    expect(report.paidOrderCount).toBe(3);
    expect(report.monthly).toEqual([
      { month: '2027-01', method: 'transferencia', payments: 1, orders: 1, amountCents: 2000 },
      { month: '2026-12', method: 'pix', payments: 3, orders: 2, amountCents: 1530 },
    ]);
  });

  it('filtra parcelas por data inclusiva sem alterar a posição total dos pedidos', () => {
    const report = buildBibliotecaAcquisitionFinanceReport(orders, { from: '2026-12-12', to: '2026-12-12' });

    expect(report.paidAmountCents).toBe(20);
    expect(report.paidPaymentCount).toBe(1);
    expect(report.paidOrderCount).toBe(1);
    expect(report.approvedAmountCents).toBe(5000);
    expect(report.outstandingAmountCents).toBe(1970);
  });

  it('rejeita datas inválidas e períodos invertidos', () => {
    expect(() => validateBibliotecaAcquisitionFinancePeriod({ from: '2027-02-30' })).toThrow('período válido');
    expect(() => validateBibliotecaAcquisitionFinancePeriod({ from: '2027-01-02', to: '2027-01-01' })).toThrow('período válido');
  });
});
