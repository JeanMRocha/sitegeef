import { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio, getBibliotecaRelatorioAgregado, getBibliotecaRelatorioAssociacao, getBibliotecaRelatorioAquisicoes, getBibliotecaRelatorioFinanceiro, getBibliotecaRelatorioInventario, getBibliotecaRelatorioSeriados, getBibliotecaRelatorioTendencia } from '@/app/admin/biblioteca/actions';
import { getCatalogReferences } from '@/app/admin/biblioteca/cadastros/actions';
import { bibliotecaReportMetrics, parseBibliotecaReportDatasets, parseBibliotecaReportMetrics } from '@/lib/biblioteca/report-datasets';
import { BibliotecaReportFilterError } from '@/lib/biblioteca/report-filters';
import { calculateBibliotecaReportFormulas, parseBibliotecaReportFormulas } from '@/lib/biblioteca/report-formulas';
import { parseBibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';
import { BibliotecaReportPdfLimitError, createBibliotecaReportPdf, MAX_REPORT_PDF_ROWS, type BibliotecaReportPdfSection } from '@/lib/biblioteca/report-pdf';

export const runtime = 'nodejs';

function dateLabel(value?: string | null) {
  return value ? new Date(`${value}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Todas';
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
    const metrics = parseBibliotecaReportMetrics(search.get('metrics'));
    const formulas = parseBibliotecaReportFormulas(search.get('formulas'));
    const breakdown = parseBibliotecaReportBreakdown(search.get('breakdown'));
    const [report, references, aggregatedRows, trendRows, associationRows, financial, inventoryRows, serialRows, acquisitionRows, loans] = await Promise.all([
      getBibliotecaRelatorio(period),
      getCatalogReferences(),
      breakdown ? getBibliotecaRelatorioAgregado(breakdown, period) : Promise.resolve([]),
      datasets.includes('tendencias') ? getBibliotecaRelatorioTendencia(period) : Promise.resolve([]),
      datasets.includes('associacao') ? getBibliotecaRelatorioAssociacao(period) : Promise.resolve([]),
      datasets.includes('financeiro') ? getBibliotecaRelatorioFinanceiro(period) : Promise.resolve(null),
      datasets.includes('inventario') ? getBibliotecaRelatorioInventario(period) : Promise.resolve([]),
      datasets.includes('seriados') ? getBibliotecaRelatorioSeriados(period) : Promise.resolve([]),
      datasets.includes('aquisicoes') ? getBibliotecaRelatorioAquisicoes(period) : Promise.resolve([]),
      datasets.some((dataset) => dataset === 'abertos' || dataset === 'atrasados')
        ? getBibliotecaEmprestimosParaExportacao(period)
        : Promise.resolve([]),
    ]);
    if (loans.length > MAX_REPORT_PDF_ROWS) {
      throw new BibliotecaReportPdfLimitError(`O PDF aceita até ${MAX_REPORT_PDF_ROWS.toLocaleString('pt-BR')} empréstimos; refine o período.`);
    }
    const location = references.localizacoes.find((item) => item.id === period.locationId)?.nome ?? 'Todas';
    const subject = references.assuntos.find((item) => item.id === period.subjectId)?.nome ?? 'Todos';
    const generatedAt = new Date(report.geradoEm).toLocaleString('pt-BR');
    const metricValues = Object.fromEntries(bibliotecaReportMetrics.map(({ id }) => [id, report[id]]));
    const selectedMetrics = bibliotecaReportMetrics
      .filter((metric) => metrics.includes(metric.id) && datasets.includes(metric.dataset))
      .map((metric) => [metric.label, report[metric.id]]);
    const formulaRows = calculateBibliotecaReportFormulas(formulas, metricValues).map((formula) => [
      `${formula.nome} · ${formula.expressao}`,
      formula.valor ?? 'Indisponível',
    ]);
    const sections: BibliotecaReportPdfSection[] = [];
    if (selectedMetrics.length) sections.push({ title: 'Indicadores selecionados', columns: ['Indicador', 'Valor'], rows: selectedMetrics });
    if (formulaRows.length) sections.push({ title: 'Fórmulas pessoais', columns: ['Fórmula', 'Resultado'], rows: formulaRows });
    if (breakdown && datasets.includes('acervo')) sections.push({
      title: `Acervo agregado por ${breakdown}`,
      columns: ['Grupo', 'Obras', 'Exemplares'],
      rows: aggregatedRows.map((row) => [row.label, row.obras, row.exemplares]),
    });
    if (datasets.includes('tendencias')) sections.push({
      title: 'Tendências mensais de circulação',
      columns: ['Mês', 'Empréstimos', 'Devoluções'],
      rows: trendRows.map((row) => [new Date(`${row.mes}T00:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }), row.emprestimos, row.devolucoes]),
    });
    if (datasets.includes('associacao')) sections.push({
      title: 'Circulação conforme estado da associação',
      columns: ['Estado', 'Empréstimos', 'Pessoas', 'Devolvidos', 'Em aberto', 'Atrasados'],
      rows: associationRows.map((row) => [row.grupo, row.emprestimos, row.pessoas, row.devolvidos, row.em_aberto, row.atrasados]),
    });
    if (financial) sections.push({
      title: 'Financeiro da circulação',
      columns: ['Indicador', 'Quantidade', 'Valor'],
      rows: [
        ['Multas geradas', financial.multasGeradas, financial.valorMultasGeradas],
        ['Multas pendentes', financial.multasPendentes, financial.valorMultasPendentes],
        ['Recebimentos conciliados', financial.recebimentos, financial.valorRecebido],
      ],
    });
    if (datasets.includes('inventario')) sections.push({
      title: 'Inventário do acervo',
      columns: ['Estado', 'Sessões', 'Esperados', 'Localizados', 'Não localizados', 'Extras', 'Pendentes'],
      rows: inventoryRows.map((row) => [row.estado, row.sessoes, row.exemplares_esperados, row.localizados, row.nao_localizados, row.extras, row.pendentes]),
    });
    if (datasets.includes('seriados')) sections.push({
      title: 'Assinaturas e fascículos',
      columns: ['Fornecedor', 'Assinaturas', 'Esperados', 'Recebidos', 'Pendentes', 'Atrasados', 'Recebimento (%)', 'Atraso médio', 'Atraso mediano'],
      rows: serialRows.map((row) => [row.fornecedor, row.assinaturas, row.fasciculos_esperados, row.recebidos, row.pendentes, row.atrasados, row.taxa_recebimento, row.atraso_medio_dias ?? '—', row.atraso_mediano_dias ?? '—']),
    });
    if (datasets.includes('aquisicoes')) sections.push({
      title: 'Aquisições — resumo operacional',
      columns: ['Situação', 'Pedidos', 'Linhas', 'Quantidade solicitada', 'Quantidade recebida'],
      rows: acquisitionRows.map((row) => [row.status, row.pedidos, row.itens, row.quantidade_solicitada, row.quantidade_recebida]),
    });
    const today = new Date().toISOString().slice(0, 10);
    const loanColumns = ['Obra', 'Exemplar', 'Leitor', 'Retirada', 'Prazo'];
    const loanRows = (rows: typeof loans) => rows.map((loan) => [
      loan.exemplares?.obra?.titulo ?? '—',
      loan.exemplares?.codigo ?? '—',
      loan.pessoas?.nome ?? '—',
      dateLabel(loan.data_retirada),
      dateLabel(loan.prazo_devolucao),
    ]);
    if (datasets.includes('abertos')) sections.push({
      title: 'Empréstimos em aberto', columns: loanColumns,
      rows: loanRows(loans.filter((loan) => loan.prazo_devolucao >= today)),
    });
    if (datasets.includes('atrasados')) sections.push({
      title: 'Empréstimos atrasados', columns: loanColumns,
      rows: loanRows(loans.filter((loan) => loan.prazo_devolucao < today)),
    });

    const pdf = await createBibliotecaReportPdf({
      generatedAt,
      filters: [`Período: ${dateLabel(period.from)} a ${dateLabel(period.to)}`, `Localização: ${location}`, `Assunto/categoria: ${subject}`],
      sections,
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="relatorio-biblioteca.pdf"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof BibliotecaReportPdfLimitError) return Response.json({ error: error.message }, { status: 413 });
    if (error instanceof BibliotecaReportFilterError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado ao relatório da Biblioteca.' }, { status: 403 });
    }
    console.error('[biblioteca/relatorios/pdf] Falha na exportação PDF:', error);
    return Response.json({ error: 'Não foi possível gerar o relatório PDF da Biblioteca.' }, { status: 500 });
  }
}
