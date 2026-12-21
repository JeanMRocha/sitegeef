import Link from 'next/link';
import { getBibliotecaEmprestimosParaExportacao, getBibliotecaRelatorio, type BibliotecaReportPeriod } from '../../actions';
import { getCatalogReferences } from '../../cadastros/actions';
import { PrintReportButton } from './print-button';
import { parseBibliotecaReportDatasets } from '@/lib/biblioteca/report-datasets';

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

function Metric({ label, value }: { label: string; value: number }) {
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
  searchParams: Promise<BibliotecaReportPeriod & { datasets?: string | string[] }>;
}) {
  const filters = await searchParams;
  const datasets = parseBibliotecaReportDatasets(filters.datasets);
  const [report, loans, references] = await Promise.all([
    getBibliotecaRelatorio(filters),
    getBibliotecaEmprestimosParaExportacao(filters),
    getCatalogReferences(),
  ]);
  const locationName = references.localizacoes.find((item) => item.id === filters.locationId)?.nome ?? 'Todas';
  const subjectName = references.assuntos.find((item) => item.id === filters.subjectId)?.nome ?? 'Todos';
  const reportParams = new URLSearchParams();
  for (const key of ['from', 'to', 'locationId', 'subjectId'] as const) {
    if (filters[key]) reportParams.set(key, filters[key]!);
  }
  if (filters.datasets) reportParams.set('datasets', Array.isArray(filters.datasets) ? filters.datasets.join(',') : filters.datasets);
  const reportHref = `/admin/biblioteca/relatorios${reportParams.toString() ? `?${reportParams.toString()}` : ''}`;
  const today = new Date().toISOString().slice(0, 10);
  const overdueLoans = loans.filter((loan) => loan.prazo_devolucao < today);

  return <main className="area-page library-report-print">
    <div className="admin-page-header library-report-print-actions">
      <Link href={reportHref} className="profile-form-btn profile-form-btn-secondary">Voltar ao relatório</Link>
      <PrintReportButton />
    </div>
    <header className="library-report-print-heading">
      <p className="admin-dashboard-kicker">GEEF · Biblioteca</p>
      <h1 className="admin-page-title">Relatório de acervo e circulação</h1>
      <p>Gerado em {new Date(report.geradoEm).toLocaleString('pt-BR')}</p>
      <p>Período de retirada: {dateLabel(filters.from)} a {dateLabel(filters.to)} · Localização: {locationName} · Assunto: {subjectName}</p>
    </header>
    {datasets.includes('acervo') && <section className="area-section"><h2>Acervo e circulação</h2><div className="module-grid">
      <Metric label="Obras ativas" value={report.obrasAtivas} />
      <Metric label="Exemplares no acervo" value={report.exemplaresTotal} />
      <Metric label="Disponíveis" value={report.exemplaresDisponiveis} />
      <Metric label="Emprestados" value={report.exemplaresEmprestados} />
      <Metric label="Reservados" value={report.exemplaresReservados} />
      <Metric label="Danificados ou perdidos" value={report.exemplaresDanificadosOuPerdidos} />
      <Metric label="Empréstimos em aberto" value={report.emprestimosAbertosCount} />
      <Metric label="Empréstimos atrasados" value={report.emprestimosAtrasadosCount} />
    </div></section>}
    {datasets.includes('gerais') && <section className="area-section"><h2>Indicadores gerais atuais</h2><div className="module-grid">
      <Metric label="Reservas aguardando" value={report.reservasAguardando} />
      <Metric label="Associações ativas" value={report.associadosAtivos} />
      <Metric label="Multas pendentes" value={report.multasPendentes} />
    </div></section>}
    {datasets.includes('atrasados') && <LoanTable title="Empréstimos atrasados" loans={overdueLoans} />}
    {datasets.includes('abertos') && <LoanTable title="Empréstimos em aberto" loans={loans} />}
  </main>;
}
