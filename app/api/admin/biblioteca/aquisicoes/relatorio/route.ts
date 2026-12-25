import { getAcquisitionReport } from '@/app/admin/biblioteca/aquisicoes/actions';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';

export const dynamic = 'force-dynamic';

function relationship<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const { orders } = await getAcquisitionReport({
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
      status: params.get('status') ?? undefined,
      supplierId: params.get('supplierId') ?? undefined,
    });
    const lines = [
      ['pedido', 'fornecedor', 'criado_em', 'situacao', 'unidades_solicitadas', 'unidades_recebidas', 'valor_estimado_brl'],
      ...orders.map((order: any) => {
        const items = order.biblioteca_itens_pedido_aquisicao ?? [];
        const selectedQuote = (order.biblioteca_cotacoes_aquisicao ?? []).find((quote: any) => quote.selecionada);
        const requested = items.reduce((sum: number, item: any) => sum + Number(item.quantidade_solicitada ?? 0), 0);
        const received = items.reduce((sum: number, item: any) => sum + Number(item.quantidade_recebida ?? 0), 0);
        const pricesComplete = items.length > 0 && items.every((item: any) => item.preco_unitario !== null && item.preco_unitario !== undefined);
        const total = pricesComplete ? items.reduce((sum: number, item: any) => sum + Number(item.preco_unitario) * Number(item.quantidade_solicitada ?? 0), 0) + Number(selectedQuote?.frete ?? 0) : null;
        return [order.numero, relationship(order.biblioteca_fornecedores)?.nome, order.criado_em, order.status, requested, received, total === null ? '' : total.toFixed(2)];
      }),
    ];
    const csv = serializeBibliotecaCsvBounded(lines, { delimiter: ';' });
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="biblioteca-aquisicoes.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
    const message = error instanceof Error ? error.message : '';
    const status = /access denied|forbidden|não autorizado/i.test(message) ? 403 : 400;
    return Response.json({ error: 'Não foi possível exportar o relatório de aquisições.' }, { status });
  }
}
