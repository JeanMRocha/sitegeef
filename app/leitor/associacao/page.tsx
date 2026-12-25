import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MembershipCard, type MembershipCardData } from '@/components/biblioteca/membership-card';
import { MembershipCardPrintButton } from '@/components/biblioteca/membership-card-print-button';
import { getLibraryAssociationVigency, libraryAssociationVigencyLabels } from '@/lib/biblioteca/association-vigency';
import { createClient } from '@/lib/supabase/server';
import { getRequestLocale } from '@/lib/multilingual/server';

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
      <div className="area-page">
        <section className="area-hero">
          <h1 className="area-hero-title">{title}</h1>
          <p className="area-subtitle">{locale === 'en' ? 'Your membership could not be loaded. Try again later.' : 'Não foi possível carregar sua associação. Tente novamente mais tarde.'}</p>
        </section>
      </div>
    );
  }

  const associations = (data ?? []) as MembershipCardData[];
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="area-page">
      <section className="area-hero">
        <div className="area-hero-top">
          <div>
            <p className="eyebrow">Biblioteca</p>
            <h1 className="area-hero-title">{title}</h1>
            <p className="area-subtitle">{locale === 'en' ? 'Only you can see the memberships linked to your GEEF account.' : 'Esta consulta mostra apenas as associações ligadas à sua conta GEEF.'}</p>
          </div>
          <div className="module-grid align-start">
            {associations.length > 0 && <MembershipCardPrintButton label={locale === 'en' ? 'Print my cards' : 'Imprimir minhas carteirinhas'} />}
            <Link href="/leitor" className="profile-form-btn profile-form-btn-secondary">{locale === 'en' ? 'Back to reader area' : 'Voltar à área do leitor'}</Link>
          </div>
        </div>
      </section>

      {associations.length ? (
        <section className="library-membership-card-print" aria-label={locale === 'en' ? 'Your library membership cards' : 'Suas carteirinhas da Biblioteca'}>
          {associations.map((association) => {
            const vigency = getLibraryAssociationVigency(association, today);
            return <MembershipCard key={`${association.codigo_cartao}:${association.inicio_em}`} association={association} vigencyLabel={libraryAssociationVigencyLabels[vigency]} isCurrent={vigency === 'vigente'} />;
          })}
        </section>
      ) : (
        <section className="area-section"><div className="area-empty">{locale === 'en' ? 'No library memberships are linked to your account.' : 'Sua conta ainda não tem associação à Biblioteca vinculada.'}</div></section>
      )}
    </div>
  );
}
