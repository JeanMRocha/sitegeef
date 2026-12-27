import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCachedUserArea } from '@/lib/areas/user-area';
import { getReaderLoanHistory } from '@/lib/biblioteca/reader-loan-history';
import { getRequestLocale } from '@/lib/multilingual/server';
import { PublicHero } from '@/components/public-hero';
import { rotaUsaMenuIcones } from '@/lib/menu-icones';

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
      <main className="area-page area-page--base">
        <PublicHero compact image="historia-estudo" title={locale === 'en' ? 'Loan history' : 'Histórico de empréstimos'} menuIcones={rotaUsaMenuIcones('/leitor/historico')} />
        <section className="area-section"><div className="lista-cartao" role="alert">{locale === 'en' ? 'Your account is not linked to a GEEF person.' : 'Sua conta não está vinculada a uma pessoa GEEF.'}</div></section>
      </main>
    );
  }

  let history;
  try {
    history = await getReaderLoanHistory(personId, page);
  } catch {
    return (
      <main className="area-page area-page--base">
        <PublicHero compact image="historia-estudo" title={locale === 'en' ? 'Loan history' : 'Histórico de empréstimos'} menuIcones={rotaUsaMenuIcones('/leitor/historico')} />
        <section className="area-section"><div className="lista-cartao" role="alert">{locale === 'en' ? 'The history could not be loaded. Try again later.' : 'Não foi possível carregar o histórico. Tente novamente mais tarde.'}</div></section>
      </main>
    );
  }

  const copy = locale === 'en'
    ? { back: 'Back to reader area', title: 'Returned loans', empty: 'You have no returned loans.', book: 'Book', code: 'Copy code', withdrawn: 'Borrowed', returned: 'Returned', page: (current: number, total: number) => `Page ${current} of ${total}`, previous: 'Previous', next: 'Next' }
    : { back: 'Voltar à área do leitor', title: 'Empréstimos devolvidos', empty: 'Você ainda não tem empréstimos devolvidos.', book: 'Obra', code: 'Código do exemplar', withdrawn: 'Retirada', returned: 'Devolução', page: (current: number, total: number) => `Página ${current} de ${total}`, previous: 'Anterior', next: 'Próxima' };

  return (
    <main className="area-page area-page--base">
      <PublicHero compact image="historia-estudo" title={copy.title} menuIcones={rotaUsaMenuIcones('/leitor/historico')} />
      <nav className="leitor-acoes"><Link href="/leitor" className="leitor-acao">{copy.back}</Link></nav>

      <section className="area-section">
        {history.loans.length ? (
          <div className="area-panel-grid">
            {history.loans.map((loan) => (
              <article key={loan.id} className="lista-cartao">
                <h3>{loan.exemplares?.obra?.titulo ?? '—'}</h3>
                {loan.exemplares?.obra?.autor && <p>{loan.exemplares.obra.autor}</p>}
                <p>{copy.code}: {loan.exemplares?.codigo ?? '—'}</p>
                <p>{copy.withdrawn}: {new Date(`${loan.data_retirada}T00:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'pt-BR')}</p>
                <p>{copy.returned}: {loan.data_devolucao ? new Date(`${loan.data_devolucao}T00:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'pt-BR') : '—'}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="lista-cartao">{copy.empty}</div>
        )}
      </section>

      {history.totalPages > 1 && (
        <nav className="form-actions-row" aria-label={locale === 'en' ? 'Loan history pages' : 'Páginas do histórico de empréstimos'}>
          {history.page > 1 && <Link className="leitor-acao" href={`/leitor/historico?page=${history.page - 1}`}>{copy.previous}</Link>}
          <span className="text-sm-muted">{copy.page(history.page, history.totalPages)} · {history.total}</span>
          {history.page < history.totalPages && <Link className="leitor-acao" href={`/leitor/historico?page=${history.page + 1}`}>{copy.next}</Link>}
        </nav>
      )}
    </main>
  );
}
