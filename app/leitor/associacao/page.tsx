import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MembershipCard, type MembershipCardData } from '@/components/biblioteca/membership-card';
import { MembershipCardPrintButton } from '@/components/biblioteca/membership-card-print-button';
import { getLibraryAssociationVigency, libraryAssociationVigencyLabels } from '@/lib/biblioteca/association-vigency';
import { createClient } from '@/lib/supabase/server';
import { getRequestLocale } from '@/lib/multilingual/server';
import { PublicHero } from '@/components/public-hero';
import { rotaUsaMenuIcones } from '@/lib/menu-icones';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    title: locale === 'en' ? 'My Library Membership | GEEF' : 'Minha associação à Biblioteca - GEEF',
    description: locale === 'en' ? 'Your private GEEF library membership and cards.' : 'Consulte sua associação e carteirinha da Biblioteca GEEF.',
  };
}

export default async function LeitorAssociacaoPage() {
  const locale = await getRequestLocale();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=%2Fleitor%2Fassociacao');

  const { data, error } = await supabase.rpc('library_reader_list_own_associations');
  const title = locale === 'en' ? 'My Library Membership' : 'Minha associação à Biblioteca';
  if (error) {
    return (
      <main className="area-page area-page--base">
        <PublicHero compact image="historia-estudo" title={title} menuIcones={rotaUsaMenuIcones('/leitor/associacao')} />
        <section className="area-section"><div className="lista-cartao" role="alert">{locale === 'en' ? 'Your membership could not be loaded. Try again later.' : 'Não foi possível carregar sua associação. Tente novamente mais tarde.'}</div></section>
      </main>
    );
  }

  const associations = (data ?? []) as MembershipCardData[];
  const today = new Date().toISOString().slice(0, 10);
  return (
    <main className="area-page area-page--base">
      <PublicHero compact image="historia-estudo" title={title} menuIcones={rotaUsaMenuIcones('/leitor/associacao')} />
      <nav className="leitor-acoes">
        {associations.length > 0 && <MembershipCardPrintButton label={locale === 'en' ? 'Print my cards' : 'Imprimir minhas carteirinhas'} />}
        <Link href="/leitor" className="leitor-acao">{locale === 'en' ? 'Back to reader area' : 'Voltar à área do leitor'}</Link>
      </nav>

      {associations.length ? (
        <section className="library-membership-card-print" aria-label={locale === 'en' ? 'Your library membership cards' : 'Suas carteirinhas da Biblioteca'}>
          {associations.map((association) => {
            const vigency = getLibraryAssociationVigency(association, today);
            return <MembershipCard key={`${association.codigo_cartao}:${association.inicio_em}`} association={association} vigencyLabel={libraryAssociationVigencyLabels[vigency]} isCurrent={vigency === 'vigente'} />;
          })}
        </section>
      ) : (
        <section className="area-section"><div className="lista-cartao">{locale === 'en' ? 'No library memberships are linked to your account.' : 'Sua conta ainda não tem associação à Biblioteca vinculada.'}</div></section>
      )}
    </main>
  );
}
