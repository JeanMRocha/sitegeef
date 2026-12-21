import { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio } from '@/app/admin/biblioteca/actions';
import { BibliotecaReportFilterError } from '@/lib/biblioteca/report-filters';

function csvCell(value: unknown) {
  const raw = String(value ?? '');
  const text = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  try {
    const search = new URL(request.url).searchParams;
    const period = {
      from: search.get('from') || undefined,
      to: search.get('to') || undefined,
      locationId: search.get('locationId') || undefined,
      subjectId: search.get('subjectId') || undefined,
    };
    const report = await getBibliotecaRelatorio(period);
    const loans = await getBibliotecaEmprestimosParaExportacao(period);
    const rows: unknown[][] = [
      ['tipo', 'obra', 'exemplar', 'data_retirada', 'leitor', 'prazo_devolucao', 'status'],
      ['acervo', 'obras_ativas', report.obrasAtivas],
      ['acervo', 'exemplares_total', report.exemplaresTotal],
      ['acervo', 'exemplares_disponiveis', report.exemplaresDisponiveis],
      ['acervo', 'exemplares_emprestados', report.exemplaresEmprestados],
      ['circulacao', 'emprestimos_abertos', report.emprestimosAbertosCount],
      ['circulacao', 'emprestimos_atrasados', report.emprestimosAtrasadosCount],
      ['circulacao', 'reservas_aguardando', report.reservasAguardando],
      ['associacao', 'associados_ativos', report.associadosAtivos],
      ['financeiro', 'multas_pendentes', report.multasPendentes],
      ...loans.map((loan) => [
        'emprestimo', loan.exemplares?.obra?.titulo, loan.exemplares?.codigo,
        loan.data_retirada, loan.pessoas?.nome, loan.prazo_devolucao,
        loan.prazo_devolucao < new Date().toISOString().slice(0, 10) ? 'atrasado' : 'em_aberto',
      ]),
    ];
    const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    return new Response(`\uFEFF${body}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="relatorio-biblioteca.csv"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaReportFilterError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado ao relatório da Biblioteca.' }, { status: 403 });
    }
    console.error('[biblioteca/relatorios] Falha na exportação CSV:', error);
    return Response.json({ error: 'Não foi possível gerar o relatório da Biblioteca.' }, { status: 500 });
  }
}
