import { getBibliotecaRelatorio } from '@/app/admin/biblioteca/actions';

function csvCell(value: unknown) {
  const raw = String(value ?? '');
  const text = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  try {
    const report = await getBibliotecaRelatorio();
    const rows: unknown[][] = [
      ['tipo', 'obra', 'exemplar', 'leitor', 'prazo_devolucao', 'status'],
      ['acervo', 'obras_ativas', report.obrasAtivas],
      ['acervo', 'exemplares_total', report.exemplaresTotal],
      ['acervo', 'exemplares_disponiveis', report.exemplaresDisponiveis],
      ['acervo', 'exemplares_emprestados', report.exemplaresEmprestados],
      ['circulacao', 'emprestimos_abertos', report.emprestimosAbertosCount],
      ['circulacao', 'emprestimos_atrasados', report.emprestimosAtrasadosCount],
      ['circulacao', 'reservas_aguardando', report.reservasAguardando],
      ['associacao', 'associados_ativos', report.associadosAtivos],
      ['financeiro', 'multas_pendentes', report.multasPendentes],
      ...((report.emprestimosAbertos as Array<{
        prazo_devolucao: string;
        pessoas?: { nome?: string | null } | null;
        exemplares?: { codigo?: string | null; obra?: { titulo?: string | null } | null } | null;
      }>).map((loan) => [
        'emprestimo', loan.exemplares?.obra?.titulo, loan.exemplares?.codigo,
        loan.pessoas?.nome, loan.prazo_devolucao,
        loan.prazo_devolucao < new Date().toISOString().slice(0, 10) ? 'atrasado' : 'em_aberto',
      ])),
    ];
    const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    return new Response(`\uFEFF${body}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="relatorio-biblioteca.csv"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return Response.json({ error: 'Acesso negado ao relatório da Biblioteca.' }, { status: 403 });
  }
}
