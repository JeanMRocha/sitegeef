import Link from 'next/link';
import { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio, getBibliotecaRelatorioAgregado, getBibliotecaRelatorioAssociacao, getBibliotecaRelatorioAquisicoes, getBibliotecaRelatorioFinanceiro, getBibliotecaRelatorioInventario, getBibliotecaRelatorioSeriados, getBibliotecaRelatorioTendencia, type BibliotecaReportPeriod } from '../../actions';
import { getCatalogReferences } from '../../cadastros/actions';
import { PrintReportButton } from './print-button';
import { bibliotecaReportMetrics, parseBibliotecaReportDatasets, parseBibliotecaReportMetrics } from '@/lib/biblioteca/report-datasets';
import { calculateBibliotecaReportFormulas, parseBibliotecaReportFormulas } from '@/lib/biblioteca/report-formulas';
import { bibliotecaReportBreakdowns, parseBibliotecaReportBreakdown } from '@/lib/biblioteca/report-breakdowns';

export const metadata = { title: 'Relatório imprimível da Biblioteca GEEF' };

type LoanRow = {
  data_retirada: string;
  prazo_devolucao: string;
  pessoas?: { nome?: string | null } | null;
  exemplares?: { codigo?: string | null; obra?: { titulo?: string | null } | null } | null;
};

function dateLabel(value?: string) {
  return value ? new Date(`${value}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Todas';
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return <article className="admin-card"><p className="text-xs-muted">{label}</p><strong className="admin-page-title">{value}</strong></article>;
}

function LoanTable({ title, loans }: { title: string; loans: LoanRow[] }) {
  return <section className="area-section">
    <h2>{title} <span className="text-sm-muted">({loans.length})</span></h2>
    {loans.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Obra</th><th>Exemplar</th><th>Leitor</th><th>Retirada</th><th>Prazo</th></tr></thead>
      <tbody>{loans.map((loan, index) => <tr key={`${loan.data_retirada}-${loan.exemplares?.codigo ?? index}-${index}`}>
        <td>{loan.exemplares?.obra?.titulo ?? '—'}</td><td>{loan.exemplares?.codigo ?? '—'}</td><td>{loan.pessoas?.nome ?? '—'}</td>
        <td>{dateLabel(loan.data_retirada)}</td><td>{dateLabel(loan.prazo_devolucao)}</td>
      </tr>)}</tbody>
    </table></div> : <p className="text-sm-muted">Nenhum registro para os filtros selecionados.</p>}
  </section>;
}

export default async function BibliotecaRelatorioImprimivelPage({
  searchParams,
}: {
  searchParams: Promise<BibliotecaReportPeriod & { datasets?: string | string[]; metrics?: string | string[]; formulas?: string; breakdown?: string }>;
}) {
  const filters = await searchParams;
  const datasets = parseBibliotecaReportDatasets(filters.datasets);
  const metrics = parseBibliotecaReportMetrics(filters.metrics);
  const formulas = parseBibliotecaReportFormulas(filters.formulas);
  const breakdown = parseBibliotecaReportBreakdown(filters.breakdown);
  const [report, loans, references, aggregatedRows, trendRows, associationRows, financialSummary, inventoryRows, serialRows, acquisitionRows] = await Promise.all([
    getBibliotecaRelatorio(filters),
    getBibliotecaEmprestimosParaExportacao(filters),
    getCatalogReferences(),
    getBibliotecaRelatorioAgregado(breakdown, filters),
    datasets.includes('tendencias') ? getBibliotecaRelatorioTendencia(filters) : Promise.resolve([]),
    datasets.includes('associacao') ? getBibliotecaRelatorioAssociacao(filters) : Promise.resolve([]),
    datasets.includes('financeiro') ? getBibliotecaRelatorioFinanceiro(filters) : Promise.resolve(null),
    datasets.includes('inventario') ? getBibliotecaRelatorioInventario(filters) : Promise.resolve([]),
    datasets.includes('seriados') ? getBibliotecaRelatorioSeriados(filters) : Promise.resolve([]),
    datasets.includes('aquisicoes') ? getBibliotecaRelatorioAquisicoes(filters) : Promise.resolve([]),
  ]);
  const locationName = references.localizacoes.find((item) => item.id === filters.locationId)?.nome ?? 'Todas';
  const subjectName = references.assuntos.find((item) => item.id === filters.subjectId)?.nome ?? 'Todos';
  const reportParams = new URLSearchParams();
  for (const key of ['from', 'to', 'locationId', 'subjectId'] as const) {
    if (filters[key]) reportParams.set(key, filters[key]!);
  }
  if (filters.datasets) reportParams.set('datasets', Array.isArray(filters.datasets) ? filters.datasets.join(',') : filters.datasets);
  if (filters.metrics !== undefined) reportParams.set('metrics', metrics.join(','));
  if (formulas.length) reportParams.set('formulas', JSON.stringify(formulas));
  if (breakdown) reportParams.set('breakdown', breakdown);
  const reportHref = `/admin/biblioteca/relatorios${reportParams.toString() ? `?${reportParams.toString()}` : ''}`;
  const today = new Date().toISOString().slice(0, 10);
  const overdueLoans = loans.filter((loan) => loan.prazo_devolucao < today);
  const metricValues = Object.fromEntries(bibliotecaReportMetrics.map(({ id }) => [id, report[id]]));
  const formulaResults = calculateBibliotecaReportFormulas(formulas, metricValues);

  return <main className="area-page library-report-print">
    <div className="admin-page-header library-report-print-actions">
      <Link href={reportHref} className="profile-form-btn profile-form-btn-secondary">Voltar ao relatório</Link>
      <PrintReportButton />
    </div>
    <header className="library-report-print-heading">
      <p className="admin-dashboard-kicker">GEEF · Biblioteca</p>
      <h1 className="admin-page-title">Relatório de acervo e circulação</h1>
      <p>Gerado em {new Date(report.geradoEm).toLocaleString('pt-BR')}</p>
      <p>Período de referência: {dateLabel(filters.from)} a {dateLabel(filters.to)} · Localização: {locationName} · Assunto: {subjectName}</p>
    </header>
    {datasets.includes('acervo') && <section className="area-section"><h2>Acervo e circulação</h2><div className="module-grid">
      {bibliotecaReportMetrics.filter((metric) => metric.dataset === 'acervo' && metrics.includes(metric.id)).map((metric) => <Metric key={metric.id} label={metric.label} value={report[metric.id]} />)}
    </div></section>}
    {datasets.includes('gerais') && <section className="area-section"><h2>Indicadores gerais atuais</h2><div className="module-grid">
      {bibliotecaReportMetrics.filter((metric) => metric.dataset === 'gerais' && metrics.includes(metric.id)).map((metric) => <Metric key={metric.id} label={metric.label} value={report[metric.id]} />)}
    </div></section>}
    {financialSummary && <section className="area-section"><h2>Financeiro da circulação</h2><div className="module-grid">
      <Metric label="Multas geradas no período" value={financialSummary.multasGeradas} />
      <Metric label="Valor das multas geradas" value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financialSummary.valorMultasGeradas)} />
      <Metric label="Multas pendentes dessas gerações" value={financialSummary.multasPendentes} />
      <Metric label="Valor pendente" value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financialSummary.valorMultasPendentes)} />
      <Metric label="Recebimentos lançados no período" value={financialSummary.recebimentos} />
      <Metric label="Valor recebido no período" value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financialSummary.valorRecebido)} />
    </div></section>}
    {formulaResults.length > 0 && <section className="area-section"><h2>Fórmulas personalizadas</h2><div className="module-grid">{formulaResults.map((formula) => <Metric key={`${formula.nome}:${formula.expressao}`} label={`${formula.nome} · ${formula.expressao}`} value={formula.valor ?? '—'} />)}</div></section>}
    {breakdown && <section className="area-section"><h2>Agregação: {bibliotecaReportBreakdowns.find((item) => item.id === breakdown)?.label}</h2>{aggregatedRows.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Grupo</th><th>Obras</th><th>Exemplares</th></tr></thead><tbody>{aggregatedRows.map((row) => <tr key={row.label}><td>{row.label}</td><td>{row.obras}</td><td>{row.exemplares}</td></tr>)}</tbody></table></div> : <p>Nenhum registro corresponde aos filtros selecionados.</p>}</section>}
    {datasets.includes('tendencias') && <section className="area-section"><h2>Tendências mensais de circulação</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Mês</th><th>Empréstimos</th><th>Devoluções</th></tr></thead><tbody>{trendRows.map((row) => <tr key={row.mes}><td>{new Date(`${row.mes}T00:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</td><td>{row.emprestimos}</td><td>{row.devolucoes}</td></tr>)}</tbody></table></div></section>}
    {datasets.includes('associacao') && <section className="area-section"><h2>Circulação conforme estado da associação</h2><p>Usa o último estado e vigência auditados até a data da retirada. Para movimentos anteriores à ativação dessa trilha, a situação aparece como indisponível; esta visão não substitui a regra de elegibilidade.</p><div className="table-surface"><table className="admin-table"><thead><tr><th>Estado na retirada</th><th>Empréstimos</th><th>Pessoas</th><th>Devolvidos</th><th>Em aberto</th><th>Atrasados</th></tr></thead><tbody>{associationRows.map((row) => <tr key={row.grupo}><td>{row.grupo}</td><td>{row.emprestimos}</td><td>{row.pessoas}</td><td>{row.devolvidos}</td><td>{row.em_aberto}</td><td>{row.atrasados}</td></tr>)}</tbody></table></div></section>}
    {datasets.includes('seriados') && <section className="area-section"><h2>Assinaturas e fascículos</h2>{serialRows.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Fornecedor</th><th>Assinaturas</th><th>Esperados</th><th>Recebidos</th><th>Pendentes</th><th>Atrasados</th><th>Recebimento (%)</th><th>Atraso médio</th><th>Atraso mediano</th></tr></thead><tbody>{serialRows.map((row) => <tr key={row.fornecedor}><td>{row.fornecedor}</td><td>{row.assinaturas}</td><td>{row.fasciculos_esperados}</td><td>{row.recebidos}</td><td>{row.pendentes}</td><td>{row.atrasados}</td><td>{row.taxa_recebimento.toFixed(1)}</td><td>{row.atraso_medio_dias ?? '—'}</td><td>{row.atraso_mediano_dias ?? '—'}</td></tr>)}</tbody></table></div> : <p>Nenhum fascículo corresponde ao período selecionado.</p>}</section>}
    {datasets.includes('aquisicoes') && <section className="area-section"><h2>Aquisições — resumo operacional</h2>{acquisitionRows.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Situação</th><th>Pedidos</th><th>Linhas</th><th>Quantidade solicitada</th><th>Quantidade recebida</th></tr></thead><tbody>{acquisitionRows.map((row) => <tr key={row.status}><td>{row.status}</td><td>{row.pedidos}</td><td>{row.itens}</td><td>{row.quantidade_solicitada}</td><td>{row.quantidade_recebida}</td></tr>)}</tbody></table></div> : <p>Nenhum pedido corresponde ao período selecionado.</p>}<p>O período usa a data de criação do pedido. Fornecedor, preços, valores, orçamento e dados pessoais não são incluídos.</p></section>}
    {datasets.includes('inventario') && <section className="area-section"><h2>Inventário do acervo</h2>
      {inventoryRows.length ? <div className="table-surface"><table className="admin-table"><thead><tr><th>Estado</th><th>Sessões</th><th>Exemplares esperados</th><th>Localizados</th><th>Não localizados</th><th>Extras</th><th>Pendentes</th></tr></thead><tbody>{inventoryRows.map((row) => <tr key={row.estado}><td>{row.estado === 'em_andamento' ? 'Em andamento' : row.estado === 'concluido' ? 'Concluído' : 'Cancelado'}</td><td>{row.sessoes}</td><td>{row.exemplares_esperados}</td><td>{row.localizados}</td><td>{row.nao_localizados}</td><td>{row.extras}</td><td>{row.pendentes}</td></tr>)}</tbody></table></div> : <p>Nenhuma sessão de inventário para os filtros selecionados.</p>}
      <p>Localização e assunto selecionam sessões pelo escopo gravado ao iniciar o inventário. Ausências não alteram nem removem exemplares.</p>
    </section>}
    {datasets.includes('atrasados') && <LoanTable title="Empréstimos atrasados" loans={overdueLoans} />}
    {datasets.includes('abertos') && <LoanTable title="Empréstimos em aberto" loans={loans} />}
  </main>;
}
