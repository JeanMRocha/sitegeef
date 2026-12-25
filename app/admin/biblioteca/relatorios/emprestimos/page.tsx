import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getBibliotecaCirculacaoLista } from '../../actions';

export const metadata = { title: 'Circulação detalhada - Biblioteca GEEF' };

type SearchParams = {
  status?: string;
  busca?: string;
  from?: string;
  to?: string;
  locationId?: string;
  subjectId?: string;
  page?: string;
};

function href(params: URLSearchParams, page: number) {
  const query = new URLSearchParams(params);
  if (page > 1) query.set('page', String(page));
  else query.delete('page');
  return `/admin/biblioteca/relatorios/emprestimos?${query}`;
}

export default async function BibliotecaEmprestimosRelatorioPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const status = params.status === 'abertos' ? 'abertos' : 'atrasados';
  const page = Math.max(1, Math.min(Number.parseInt(params.page ?? '1', 10) || 1, 100_000));
  const filters = {
    status,
    busca: params.busca?.trim().slice(0, 120) ?? '',
    from: params.from || undefined,
    to: params.to || undefined,
    locationId: params.locationId || undefined,
    subjectId: params.subjectId || undefined,
  } as const;
  let result: Awaited<ReturnType<typeof getBibliotecaCirculacaoLista>>;
  let searchError = '';
  try {
    result = await getBibliotecaCirculacaoLista({ ...filters, page });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Busca ampla demais')) {
      searchError = error.message;
      result = { loans: [], total: 0, page: 1, pageSize: 25 };
    } else {
      throw error;
    }
  }
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  if (page > totalPages) {
    const canonical = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) canonical.set(key, value); });
    if (totalPages > 1) canonical.set('page', String(totalPages));
    redirect(`/admin/biblioteca/relatorios/emprestimos${canonical.size ? `?${canonical}` : ''}`);
  }
  const today = new Date().toISOString().slice(0, 10);
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
  const exportHref = `/api/admin/biblioteca/circulacao?${query}`;

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{status === 'atrasados' ? 'Empréstimos atrasados' : 'Empréstimos em aberto'}</h1>
          <p className="admin-page-subtitle">{result.total} registro{result.total === 1 ? '' : 's'} · lista completa com filtros e exportação.</p>
        </div>
        <Link className="profile-form-btn profile-form-btn-secondary" href="/admin/biblioteca/relatorios">Relatórios</Link>
      </div>

      <section className="area-section">
        <form method="get" className="admin-form module-grid align-start">
          <label className="profile-form-field"><span>Situação</span><select name="status" className="profile-form-input" defaultValue={status}><option value="atrasados">Atrasados</option><option value="abertos">Todos em aberto</option></select></label>
          <label className="profile-form-field"><span>Pessoa, obra ou código</span><input className="profile-form-input" name="busca" maxLength={120} defaultValue={filters.busca} placeholder="Nome, título ou código" /></label>
          <label className="profile-form-field"><span>Retirada desde</span><input className="profile-form-input" type="date" name="from" defaultValue={filters.from} /></label>
          <label className="profile-form-field"><span>Retirada até</span><input className="profile-form-input" type="date" name="to" defaultValue={filters.to} /></label>
          {filters.locationId && <input type="hidden" name="locationId" value={filters.locationId} />}
          {filters.subjectId && <input type="hidden" name="subjectId" value={filters.subjectId} />}
          <button className="profile-form-btn profile-form-btn-primary" type="submit">Filtrar</button>
          <Link className="profile-form-btn profile-form-btn-secondary" href={exportHref}>Exportar CSV</Link>
        </form>
      </section>

      {searchError && <p role="alert" className="text-sm-muted">{searchError}</p>}

      <section className="area-section">
        <div className="table-surface library-report-table-wrap" role="region" aria-label="Empréstimos, tabela com rolagem horizontal" tabIndex={0}>
          <table className="admin-table">
            <thead><tr><th>Pessoa</th><th>Obra</th><th>Código do exemplar</th><th>Retirada</th><th>Prazo</th><th>Atraso</th><th>Ação</th></tr></thead>
            <tbody>{result.loans.map((loan: any) => {
              const overdueDays = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${loan.prazo_devolucao}T00:00:00Z`)) / 86_400_000));
              return <tr key={loan.id}>
                <td>{loan.pessoas?.nome ?? '—'}</td>
                <td>{loan.exemplares?.obra?.titulo ?? '—'}</td>
                <td>{loan.exemplares?.codigo ?? '—'}</td>
                <td>{new Date(`${loan.data_retirada}T00:00:00`).toLocaleDateString('pt-BR')}</td>
                <td>{new Date(`${loan.prazo_devolucao}T00:00:00`).toLocaleDateString('pt-BR')}</td>
                <td>{status === 'atrasados' ? `${overdueDays} dia${overdueDays === 1 ? '' : 's'}` : '—'}</td>
                <td><Link className="profile-form-btn profile-form-btn-secondary" href={`/admin/biblioteca/emprestimos/${loan.id}`}>Abrir</Link></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {result.loans.length === 0 && <p className="area-empty">Nenhum empréstimo corresponde aos filtros.</p>}
      </section>

      {totalPages > 1 && <nav className="page-pagination" aria-label="Paginação da circulação">
        {page > 1 ? <Link href={href(query, page - 1)} className="profile-form-btn profile-form-btn-secondary" rel="prev">Anterior</Link> : <span />}
        <span className="page-pagination-label">Página {page} de {totalPages}</span>
        {page < totalPages ? <Link href={href(query, page + 1)} className="profile-form-btn profile-form-btn-secondary" rel="next">Próxima</Link> : <span />}
      </nav>}
    </div>
  );
}
