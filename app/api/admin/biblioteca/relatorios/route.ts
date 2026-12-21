import { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio } from '@/app/admin/biblioteca/actions';
import { BibliotecaReportFilterError } from '@/lib/biblioteca/report-filters';
import { parseBibliotecaReportDatasets } from '@/lib/biblioteca/report-datasets';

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
    const datasets = parseBibliotecaReportDatasets(search.get('datasets'));
    const report = await getBibliotecaRelatorio(period);
    const requestedLoans = datasets.some((dataset) => dataset === 'abertos' || dataset === 'atrasados')
      ? await getBibliotecaEmprestimosParaExportacao(period)
      : [];
    const today = new Date().toISOString().slice(0, 10);
    const loans = datasets.includes('abertos')
      ? requestedLoans
      : requestedLoans.filter((loan) => loan.prazo_devolucao < today);
    const rows: unknown[][] = [
      ['tipo', 'obra', 'exemplar', 'data_retirada', 'leitor', 'prazo_devolucao', 'status'],
      ...(datasets.includes('acervo') ? [
        ['acervo', 'obras_ativas', report.obrasAtivas],
        ['acervo', 'exemplares_total', report.exemplaresTotal],
        ['acervo', 'exemplares_disponiveis', report.exemplaresDisponiveis],
        ['acervo', 'exemplares_emprestados', report.exemplaresEmprestados],
      ] : []),
      ...(datasets.includes('gerais') ? [
        ['gerais', 'reservas_aguardando', report.reservasAguardando],
        ['gerais', 'associados_ativos', report.associadosAtivos],
        ['gerais', 'multas_pendentes', report.multasPendentes],
      ] : []),
      ...(datasets.includes('abertos') ? [['circulacao', 'emprestimos_abertos', report.emprestimosAbertosCount]] : []),
      ...(datasets.includes('atrasados') ? [['circulacao', 'emprestimos_atrasados', report.emprestimosAtrasadosCount]] : []),
      ...((datasets.includes('abertos') || datasets.includes('atrasados')) ? loans.map((loan) => [
        'emprestimo', loan.exemplares?.obra?.titulo, loan.exemplares?.codigo,
        loan.data_retirada, loan.pessoas?.nome, loan.prazo_devolucao,
        loan.prazo_devolucao < today ? 'atrasado' : 'em_aberto',
      ]) : []),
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
