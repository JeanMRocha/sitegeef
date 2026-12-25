import { getBibliotecaAcquisitionsFinance } from '@/app/admin/financeiro/actions';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';
import {
  buildBibliotecaAcquisitionFinanceReport,
  type BibliotecaAcquisitionFinanceOrder,
} from '@/lib/financeiro/biblioteca-acquisition-report';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const search = new URL(request.url).searchParams;
    const rawOrders = await getBibliotecaAcquisitionsFinance();
    const report = buildBibliotecaAcquisitionFinanceReport(rawOrders as BibliotecaAcquisitionFinanceOrder[], {
      from: search.get('from') || undefined,
      to: search.get('to') || undefined,
    });
    const rows = [
      ['registro', 'mes', 'forma_pagamento', 'parcelas', 'pedidos', 'pago_periodo_brl', 'aprovado_atual_brl', 'saldo_aberto_atual_brl'],
      ['total_periodo', '', '', report.paidPaymentCount, report.paidOrderCount, (report.paidAmountCents / 100).toFixed(2), '', ''],
      ['posicao_atual', '', '', '', '', '', (report.approvedAmountCents / 100).toFixed(2), (report.outstandingAmountCents / 100).toFixed(2)],
      ...report.monthly.map((row) => ['pagamento', row.month, row.method, row.payments, row.orders, (row.amountCents / 100).toFixed(2), '', '']),
    ];
    return new Response(serializeBibliotecaCsvBounded(rows, { delimiter: ';' }), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="financeiro-aquisicoes-biblioteca.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
    const message = error instanceof Error ? error.message : '';
    const status = /access denied|forbidden|não autorizado|acesso ao módulo financeiro/i.test(message) ? 403 : 400;
    return Response.json({ error: 'Não foi possível exportar o relatório financeiro de aquisições.' }, { status });
  }
}
