import { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio, getBibliotecaRelatorioAgregado, getBibliotecaRelatorioAssociacao, getBibliotecaRelatorioAquisicoes, getBibliotecaRelatorioFinanceiro, getBibliotecaRelatorioInventario, getBibliotecaRelatorioSeriados, getBibliotecaRelatorioTendencia } from '@/app/admin/biblioteca/actions';
import { BibliotecaReportFilterError } from '@/lib/biblioteca/report-filters';
import { bibliotecaReportMetrics, parseBibliotecaReportDatasets, parseBibliotecaReportMetrics, type BibliotecaReportMetric } from '@/lib/biblioteca/report-datasets';
import { calculateBibliotecaReportFormulas, parseBibliotecaReportFormulas } from '@/lib/biblioteca/report-formulas';
import { parseBibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';
import { BibliotecaCsvLimitError, serializeBibliotecaCsvBounded } from '@/lib/biblioteca/csv';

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
    const metrics = parseBibliotecaReportMetrics(search.get('metrics'));
    const formulas = parseBibliotecaReportFormulas(search.get('formulas'));
    const breakdown = parseBibliotecaReportBreakdown(search.get('breakdown'));
    const report = await getBibliotecaRelatorio(period);
    const aggregatedRows = await getBibliotecaRelatorioAgregado(breakdown, period);
    const trendRows = datasets.includes('tendencias') ? await getBibliotecaRelatorioTendencia(period) : [];
    const associationRows = datasets.includes('associacao') ? await getBibliotecaRelatorioAssociacao(period) : [];
    const financial = datasets.includes('financeiro') ? await getBibliotecaRelatorioFinanceiro(period) : null;
    const inventoryRows = datasets.includes('inventario') ? await getBibliotecaRelatorioInventario(period) : [];
    const serialRows = datasets.includes('seriados') ? await getBibliotecaRelatorioSeriados(period) : [];
    const acquisitionRows = datasets.includes('aquisicoes') ? await getBibliotecaRelatorioAquisicoes(period) : [];
    const requestedLoans = datasets.some((dataset) => dataset === 'abertos' || dataset === 'atrasados')
      ? await getBibliotecaEmprestimosParaExportacao(period)
      : [];
    const today = new Date().toISOString().slice(0, 10);
    const loans = datasets.includes('abertos')
      ? requestedLoans
      : requestedLoans.filter((loan) => loan.prazo_devolucao < today);
    const metricValues: Record<BibliotecaReportMetric, number> = {
      obrasAtivas: report.obrasAtivas,
      exemplaresTotal: report.exemplaresTotal,
      exemplaresDisponiveis: report.exemplaresDisponiveis,
      exemplaresEmprestados: report.exemplaresEmprestados,
      exemplaresReservados: report.exemplaresReservados,
      exemplaresDanificadosOuPerdidos: report.exemplaresDanificadosOuPerdidos,
      emprestimosAbertosCount: report.emprestimosAbertosCount,
      emprestimosAtrasadosCount: report.emprestimosAtrasadosCount,
      reservasAguardando: report.reservasAguardando,
      associadosAtivos: report.associadosAtivos,
      multasPendentes: report.multasPendentes,
      disponibilidadePercentual: report.disponibilidadePercentual,
      reservasPercentual: report.reservasPercentual,
      atrasoPercentual: report.atrasoPercentual,
    };
    const rows: unknown[][] = [
      ['tipo', 'indicador', 'valor', 'obra', 'exemplar', 'data_retirada', 'leitor', 'prazo_devolucao', 'status', 'detalhe'],
      ...bibliotecaReportMetrics
        .filter((metric) => metrics.includes(metric.id) && datasets.includes(metric.dataset))
        .map((metric) => ['metrica', metric.id.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`), metricValues[metric.id], '', '', '', '', '', '', '']),
      ...calculateBibliotecaReportFormulas(formulas, metricValues).map((formula) => ['formula', formula.nome, formula.valor ?? '', '', '', '', '', '', '', '']),
      ...aggregatedRows.map((row) => ['agregacao', `${breakdown}:${row.label}`, row.obras, '', '', '', '', '', '', row.exemplares]),
      ...trendRows.map((row) => ['tendencia', 'emprestimos', row.emprestimos, '', '', row.mes, '', '', '', `devoluções: ${row.devolucoes}`]),
      ...associationRows.map((row) => ['associacao', row.grupo, row.emprestimos, '', '', '', '', '', '', `pessoas: ${row.pessoas}; devolvidos: ${row.devolvidos}; em aberto: ${row.em_aberto}; atrasados: ${row.atrasados}`]),
      ...(financial ? [
        ['financeiro', 'multas_geradas', financial.multasGeradas, '', '', '', '', '', '', `valor: ${financial.valorMultasGeradas}`],
        ['financeiro', 'multas_pendentes', financial.multasPendentes, '', '', '', '', '', '', `valor: ${financial.valorMultasPendentes}`],
        ['financeiro', 'recebimentos', financial.recebimentos, '', '', '', '', '', '', `valor: ${financial.valorRecebido}`],
      ] : []),
      ...inventoryRows.map((row) => ['inventario', row.estado, row.sessoes, '', '', '', '', '', '', `esperados: ${row.exemplares_esperados}; localizados: ${row.localizados}; não localizados: ${row.nao_localizados}; extras: ${row.extras}; pendentes: ${row.pendentes}`]),
      ...serialRows.map((row) => ['seriados', row.fornecedor, row.assinaturas, '', '', '', '', '', '', `esperados: ${row.fasciculos_esperados}; recebidos: ${row.recebidos}; pendentes: ${row.pendentes}; atrasados: ${row.atrasados}; taxa de recebimento (%): ${row.taxa_recebimento}; atraso médio (dias): ${row.atraso_medio_dias ?? ''}; atraso mediano (dias): ${row.atraso_mediano_dias ?? ''}`]),
      ...acquisitionRows.map((row) => ['aquisicoes', row.status, row.pedidos, '', '', '', '', '', '', `linhas: ${row.itens}; quantidade solicitada: ${row.quantidade_solicitada}; quantidade recebida: ${row.quantidade_recebida}`]),
      ...((datasets.includes('abertos') || datasets.includes('atrasados')) ? loans.map((loan) => [
        'emprestimo', '', '', loan.exemplares?.obra?.titulo, loan.exemplares?.codigo,
        loan.data_retirada, loan.pessoas?.nome, loan.prazo_devolucao,
        loan.prazo_devolucao < today ? 'atrasado' : 'em_aberto', '',
      ]) : []),
    ];
    return new Response(serializeBibliotecaCsvBounded(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="relatorio-biblioteca.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaCsvLimitError) return Response.json({ error: error.message }, { status: 413 });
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
