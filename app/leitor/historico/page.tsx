import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCachedUserArea } from '@/lib/areas/user-area';
import { getReaderLoanHistory } from '@/lib/biblioteca/reader-loan-history';
import { getRequestLocale } from '@/lib/multilingual/server';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    title: locale === 'en' ? 'Loan History | GEEF Library' : 'Histórico de empréstimos - Biblioteca GEEF',
    description: locale === 'en' ? 'Your returned GEEF library loans.' : 'Consulte seus empréstimos devolvidos na Biblioteca GEEF.',
  };
}

export default async function LeitorHistoricoPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const locale = await getRequestLocale();
  const { page: requestedPage } = await searchParams;
  const pageNumber = Number.parseInt(requestedPage ?? '1', 10);
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=%2Fleitor%2Fhistorico');

  const area = await getCachedUserArea(user.id);
  const personId = area.usuario?.pessoa_id;
  if (!area.usuario || !personId) {
    return (
      <div className="area-page">
        <section className="area-hero">
          <h1 className="area-hero-title">{locale === 'en' ? 'Loan history' : 'Histórico de empréstimos'}</h1>
          <p className="area-subtitle">{locale === 'en' ? 'Your account is not linked to a GEEF person.' : 'Sua conta não está vinculada a uma pessoa GEEF.'}</p>
        </section>
      </div>
    );
  }

  let history;
  try {
    history = await getReaderLoanHistory(personId, page);
  } catch {
    return (
      <div className="area-page">
        <section className="area-hero">
          <h1 className="area-hero-title">{locale === 'en' ? 'Loan history' : 'Histórico de empréstimos'}</h1>
          <p className="area-subtitle">{locale === 'en' ? 'The history could not be loaded. Try again later.' : 'Não foi possível carregar o histórico. Tente novamente mais tarde.'}</p>
        </section>
      </div>
    );
  }

  const copy = locale === 'en'
    ? { back: 'Back to reader area', title: 'Returned loans', empty: 'You have no returned loans.', book: 'Book', code: 'Copy code', withdrawn: 'Borrowed', returned: 'Returned', page: (current: number, total: number) => `Page ${current} of ${total}`, previous: 'Previous', next: 'Next' }
    : { back: 'Voltar à área do leitor', title: 'Empréstimos devolvidos', empty: 'Você ainda não tem empréstimos devolvidos.', book: 'Obra', code: 'Código do exemplar', withdrawn: 'Retirada', returned: 'Devolução', page: (current: number, total: number) => `Página ${current} de ${total}`, previous: 'Anterior', next: 'Próxima' };

  return (
    <div className="area-page">
      <section className="area-hero">
        <div className="area-hero-top">
          <div>
            <p className="eyebrow">Biblioteca</p>
            <h1 className="area-hero-title">{copy.title}</h1>
            <p className="area-subtitle">{locale === 'en' ? 'A private history of your returned books.' : 'Histórico privado das obras que você já devolveu.'}</p>
          </div>
          <Link href="/leitor" className="profile-form-btn profile-form-btn-secondary">{copy.back}</Link>
        </div>
      </section>

      <section className="area-section">
        <div className="table-surface">
          {history.loans.length ? (
            <table className="admin-table">
              <thead>
                <tr><th>{copy.book}</th><th>{copy.code}</th><th>{copy.withdrawn}</th><th>{copy.returned}</th></tr>
              </thead>
              <tbody>
                {history.loans.map((loan) => (
                  <tr key={loan.id}>
                    <td><strong>{loan.exemplares?.obra?.titulo ?? '—'}</strong>{loan.exemplares?.obra?.autor && <p className="text-sm-muted">{loan.exemplares.obra.autor}</p>}</td>
                    <td>{loan.exemplares?.codigo ?? '—'}</td>
                    <td>{new Date(`${loan.data_retirada}T00:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'pt-BR')}</td>
                    <td>{loan.data_devolucao ? new Date(`${loan.data_devolucao}T00:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'pt-BR') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="area-empty">{copy.empty}</div>
          )}
        </div>
      </section>

      {history.totalPages > 1 && (
        <nav className="form-actions-row" aria-label={locale === 'en' ? 'Loan history pages' : 'Páginas do histórico de empréstimos'}>
          {history.page > 1 && <Link className="profile-form-btn profile-form-btn-secondary" href={`/leitor/historico?page=${history.page - 1}`}>{copy.previous}</Link>}
          <span className="text-sm-muted">{copy.page(history.page, history.totalPages)} · {history.total}</span>
          {history.page < history.totalPages && <Link className="profile-form-btn profile-form-btn-secondary" href={`/leitor/historico?page=${history.page + 1}`}>{copy.next}</Link>}
        </nav>
      )}
    </div>
  );
}
