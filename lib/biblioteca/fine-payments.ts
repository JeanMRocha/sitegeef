export type LibraryFinePaymentAmount = { valor: number | string };

export function summarizeLibraryFinePayments(
  total: number | string,
  payments: LibraryFinePaymentAmount[] = [],
) {
  const totalCents = Math.max(0, Math.round(Number(total) * 100));
  const paidCents = payments.reduce(
    (sum, payment) => sum + Math.max(0, Math.round(Number(payment.valor) * 100)),
    0,
  );
  return {
    paid: paidCents / 100,
    balance: Math.max(0, totalCents - paidCents) / 100,
  };
}
