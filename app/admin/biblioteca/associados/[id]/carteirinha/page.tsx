import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBibliotecaAssociacoes } from '../../../actions';
import { code39Bars } from '@/lib/biblioteca/code39';
import { getLibraryAssociationVigency, libraryAssociationVigencyLabels } from '@/lib/biblioteca/association-vigency';
import { PrintMembershipCardButton } from './print-button';

export const metadata = { title: 'Carteirinha de associado - Biblioteca GEEF' };

function Barcode({ value }: { value: string }) {
  const { bars, width } = code39Bars(value);
  return <svg className="library-label-barcode library-membership-barcode" viewBox={`0 0 ${width} 48`} role="img" aria-label={`Código de barras ${value}`}>
    {bars.map((bar, index) => <rect key={`${bar.x}-${index}`} x={bar.x} y="0" width={bar.width} height="48" fill="#000" />)}
  </svg>;
}

export default async function BibliotecaCarteirinhaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const association = ((await getBibliotecaAssociacoes()) as Array<{
    id: string;
    nome: string;
    status: string;
    inicio_em: string;
    fim_em: string | null;
    tipo_associacao_nome: string | null;
    codigo_cartao: string;
  }>).find((item) => item.id === id);
  if (!association) notFound();

  const vigency = getLibraryAssociationVigency(association, new Date().toISOString().slice(0, 10));
  const active = vigency === 'vigente';
  return <main className="area-page library-membership-card-page">
    <div className="admin-page-header library-membership-card-toolbar">
      <div><h1 className="admin-page-title">Carteirinha da Biblioteca</h1><p className="admin-page-subtitle">Código permanente da associação para leitura por código de barras.</p></div>
      <div className="module-grid align-start"><PrintMembershipCardButton /><Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar aos associados</Link></div>
    </div>
    <section className="library-membership-card-print" aria-label="Carteirinha para impressão">
      <article className="library-membership-card">
        <header><span>GEEF · Biblioteca</span><strong>CARTEIRINHA DE ASSOCIADO</strong></header>
        <h2>{association.nome}</h2>
        <p>{association.tipo_associacao_nome || 'Associado da Biblioteca'}</p>
        <p>Vigência: {new Date(`${association.inicio_em}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })} a {association.fim_em ? new Date(`${association.fim_em}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'indeterminada'}</p>
        <strong className={active ? 'library-card-status-active' : 'library-card-status-inactive'}>{libraryAssociationVigencyLabels[vigency]}</strong>
        <Barcode value={association.codigo_cartao} />
        <span className="library-label-code">{association.codigo_cartao}</span>
      </article>
    </section>
  </main>;
}
