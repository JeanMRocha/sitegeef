import Link from 'next/link';
import { getBibliotecaRelatorio } from '../actions';

export const metadata = { title: 'Relatórios da Biblioteca GEEF' };

type LoanRow = {
  id: string;
  prazo_devolucao: string;
  pessoas?: { nome?: string | null } | null;
  exemplares?: { codigo?: string | null; obra?: { titulo?: string | null } | null } | null;
};

function Metric({ label, value }: { label: string; value: number }) {
  return <article className="admin-card"><p className="text-xs-muted">{label}</p><strong className="admin-page-title">{value}</strong></article>;
}

function LoansTable({ loans, empty, label }: { loans: LoanRow[]; empty: string; label: string }) {
  if (!loans.length) return <p className="text-sm-muted">{empty}</p>;
  return (
    <>
      <div className="table-surface library-report-table-wrap" role="region" aria-label={`${label}, tabela com rolagem horizontal`} tabIndex={0}>
        <table className="admin-table">
          <thead><tr><th>Obra</th><th>Exemplar</th><th>Leitor</th><th>Prazo</th><th>Ação</th></tr></thead>
          <tbody>{loans.map((loan) => (
            <tr key={loan.id}>
              <td>{loan.exemplares?.obra?.titulo ?? '—'}</td>
              <td>{loan.exemplares?.codigo ?? '—'}</td>
              <td>{loan.pessoas?.nome ?? '—'}</td>
              <td>{new Date(`${loan.prazo_devolucao}T00:00:00`).toLocaleDateString('pt-BR')}</td>
              <td><Link href={`/admin/biblioteca/emprestimos/${loan.id}`} className="profile-form-btn profile-form-btn-secondary">Abrir</Link></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="library-report-scroll-hint text-sm-muted">Deslize horizontalmente para consultar todas as colunas.</p>
    </>
  );
}

export default async function BibliotecaRelatoriosPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const period = await searchParams;
  const report = await getBibliotecaRelatorio(period);
  const openLoans = report.emprestimosAbertos as LoanRow[];
  const overdueLoans = report.emprestimosAtrasados as LoanRow[];
  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div><h1 className="admin-page-title">Relatórios da Biblioteca</h1><p className="admin-page-subtitle">Situação do acervo e circulação · atualizado a cada minuto</p></div>
        <div className="module-grid align-start">
          <form action="/api/admin/biblioteca/relatorios" method="get"><input type="hidden" name="from" value={period.from ?? ''} /><input type="hidden" name="to" value={period.to ?? ''} /><button type="submit" className="profile-form-btn profile-form-btn-primary">Exportar CSV</button></form>
          <Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link>
        </div>
      </div>
      <section className="area-section"><h2>Período da circulação</h2><form method="get" className="module-grid align-start"><label className="profile-form-field"><span>Retiradas a partir de</span><input type="date" name="from" defaultValue={period.from} className="profile-form-input" /></label><label className="profile-form-field"><span>Retiradas até</span><input type="date" name="to" defaultValue={period.to} className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Aplicar período</button><Link href="/admin/biblioteca/relatorios" className="profile-form-btn profile-form-btn-secondary">Limpar período</Link></form><p className="text-sm-muted">O filtro altera somente os empréstimos em aberto e atrasados; os indicadores gerais representam a situação atual do acervo.</p></section>
      <section className="module-grid">
        <Metric label="Obras ativas" value={report.obrasAtivas} />
        <Metric label="Exemplares no acervo" value={report.exemplaresTotal} />
        <Metric label="Disponíveis" value={report.exemplaresDisponiveis} />
        <Metric label="Emprestados" value={report.exemplaresEmprestados} />
        <Metric label="Reservados" value={report.exemplaresReservados} />
        <Metric label="Danificados ou perdidos" value={report.exemplaresDanificadosOuPerdidos} />
        <Metric label="Empréstimos em aberto" value={report.emprestimosAbertosCount} />
        <Metric label="Empréstimos atrasados" value={report.emprestimosAtrasadosCount} />
        <Metric label="Reservas aguardando" value={report.reservasAguardando} />
        <Metric label="Associações ativas" value={report.associadosAtivos} />
        <Metric label="Multas pendentes" value={report.multasPendentes} />
      </section>
      <section className="area-section">
        <h2>Empréstimos atrasados</h2>
        <LoansTable loans={overdueLoans} empty="Não há empréstimos atrasados." label="Empréstimos atrasados" />
      </section>
      <section className="area-section">
        <h2>Empréstimos em aberto</h2>
        <LoansTable loans={openLoans} empty="Não há empréstimos em aberto." label="Empréstimos em aberto" />
      </section>
    </div>
  );
}
