import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { parseSerialReportFilters, SerialReportFilterError, serializeSerialSupplierCsv } from '@/lib/biblioteca/serial-report-filters';
import { BibliotecaCsvLimitError } from '@/lib/biblioteca/csv';

export async function GET(request: Request) {
  try {
    await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
    const search = new URL(request.url).searchParams;
    const filters = parseSerialReportFilters({ start: search.get('inicio'), end: search.get('fim') });
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('biblioteca_seriado_desempenho_fornecedor', {
      p_data_inicio: filters.start,
      p_data_fim: filters.end,
    });
    if (error) throw error;
    const body = serializeSerialSupplierCsv(data ?? []);
    return new Response(`\uFEFF${body}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="pontualidade-periodicos.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
    if (error instanceof SerialReportFilterError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado ao relatório da Biblioteca.' }, { status: 403 });
    console.error('[biblioteca/seriados] Falha na exportação CSV de pontualidade:', error);
    return Response.json({ error: 'Não foi possível gerar o relatório de periódicos.' }, { status: 500 });
  }
}
