import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBibliotecaAssociacoes } from '../../../actions';
import { getLibraryAssociationVigency, libraryAssociationVigencyLabels } from '@/lib/biblioteca/association-vigency';
import { MembershipCard, type MembershipCardData } from '@/components/biblioteca/membership-card';
import { PrintMembershipCardButton } from './print-button';

export const metadata = { title: 'Carteirinha de associado - Biblioteca GEEF' };

export default async function BibliotecaCarteirinhaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const association = ((await getBibliotecaAssociacoes()) as Array<MembershipCardData & { id: string }>).find((item) => item.id === id);
  if (!association) notFound();

  const vigency = getLibraryAssociationVigency(association, new Date().toISOString().slice(0, 10));
  const active = vigency === 'vigente';
  const cardData: MembershipCardData = { ...association, circulacao_bloqueada: association.circulacao_bloqueada ?? false };
  return <main className="area-page library-membership-card-page">
    <div className="admin-page-header library-membership-card-toolbar">
      <div><h1 className="admin-page-title">Carteirinha da Biblioteca</h1><p className="admin-page-subtitle">Código permanente da associação para leitura por código de barras.</p></div>
      <div className="module-grid align-start"><PrintMembershipCardButton /><Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar aos associados</Link></div>
    </div>
    <section className="library-membership-card-print" aria-label="Carteirinha para impressão">
      <MembershipCard association={cardData} vigencyLabel={libraryAssociationVigencyLabels[vigency]} isCurrent={active} />
    </section>
  </main>;
}
