export type BibliotecaAcquisitionPayment = {
  id: string;
  valor: number | string;
  data_pagamento: string;
  forma_pagamento: string;
};

export type BibliotecaAcquisitionFinanceOrder = {
  pedido_id: string;
  status: string;
  valor_aprovado: number | string;
  valor_pago: number | string;
  saldo: number | string;
  pagamentos: BibliotecaAcquisitionPayment[];
};

export type BibliotecaAcquisitionFinancePeriod = {
  from?: string;
  to?: string;
};

export type BibliotecaAcquisitionFinanceReport = {
  from?: string;
  to?: string;
  payments: BibliotecaAcquisitionPayment[];
  monthly: Array<{
    month: string;
    method: string;
    payments: number;
    orders: number;
    amountCents: number;
  }>;
  paidPaymentCount: number;
  paidOrderCount: number;
  paidAmountCents: number;
  approvedAmountCents: number;
  outstandingAmountCents: number;
};

function cents(value: number | string) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('O relatório recebeu um valor financeiro inválido.');
  return Math.round(amount * 100);
}

function validDate(value: string | undefined) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateBibliotecaAcquisitionFinancePeriod(period: BibliotecaAcquisitionFinancePeriod) {
  if (!validDate(period.from) || !validDate(period.to) || (period.from && period.to && period.from > period.to)) {
    throw new Error('Informe um período válido para o relatório financeiro.');
  }
  return { from: period.from || undefined, to: period.to || undefined };
}

export function buildBibliotecaAcquisitionFinanceReport(
  orders: BibliotecaAcquisitionFinanceOrder[],
  requestedPeriod: BibliotecaAcquisitionFinancePeriod = {},
): BibliotecaAcquisitionFinanceReport {
  const period = validateBibliotecaAcquisitionFinancePeriod(requestedPeriod);
  const groups = new Map<string, { month: string; method: string; payments: number; orders: Set<string>; amountCents: number }>();
  const includedPayments: BibliotecaAcquisitionPayment[] = [];
  const paidOrders = new Set<string>();

  for (const order of orders) {
    for (const payment of order.pagamentos ?? []) {
      if (!validDate(payment.data_pagamento)
        || (period.from && payment.data_pagamento < period.from)
        || (period.to && payment.data_pagamento > period.to)) continue;
      includedPayments.push(payment);
      paidOrders.add(order.pedido_id);
      const month = payment.data_pagamento.slice(0, 7);
      const key = `${month}:${payment.forma_pagamento}`;
      const group = groups.get(key) ?? {
        month,
        method: payment.forma_pagamento,
        payments: 0,
        orders: new Set<string>(),
        amountCents: 0,
      };
      group.payments += 1;
      group.orders.add(order.pedido_id);
      group.amountCents += cents(payment.valor);
      groups.set(key, group);
    }
  }

  return {
    ...period,
    payments: includedPayments,
    monthly: [...groups.values()]
      .map((group) => ({
        month: group.month,
        method: group.method,
        payments: group.payments,
        orders: group.orders.size,
        amountCents: group.amountCents,
      }))
      .sort((left, right) => right.month.localeCompare(left.month) || left.method.localeCompare(right.method)),
    paidPaymentCount: includedPayments.length,
    paidOrderCount: paidOrders.size,
    paidAmountCents: includedPayments.reduce((sum, payment) => sum + cents(payment.valor), 0),
    approvedAmountCents: orders
      .filter((order) => order.status !== 'cancelado')
      .reduce((sum, order) => sum + cents(order.valor_aprovado), 0),
    outstandingAmountCents: orders
      .filter((order) => order.status !== 'cancelado')
      .reduce((sum, order) => sum + cents(order.saldo), 0),
  };
}
