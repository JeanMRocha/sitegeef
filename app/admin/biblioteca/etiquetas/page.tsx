import Link from 'next/link';
import { code39Bars } from '@/lib/biblioteca/code39';
import { getExemplarLabels } from './actions';
import { PrintLabelsButton } from './print-button';

export const metadata = { title: 'Etiquetas dos exemplares - Biblioteca GEEF' };

type LabelRow = { id: string; codigo: string; localizacao?: string | null; obra?: { titulo?: string | null } | null };

function Barcode({ value }: { value: string }) {
  try {
    const { bars, width } = code39Bars(value);
    return <svg className="library-label-barcode" viewBox={`0 0 ${width} 48`} role="img" aria-label={`Código de barras ${value}`}>
      {bars.map((bar, index) => <rect key={`${bar.x}-${index}`} x={bar.x} y="0" width={bar.width} height="48" fill="#000" />)}
    </svg>;
  } catch {
    return <p className="library-label-barcode-error">Código sem suporte para Code 39</p>;
  }
}

export default async function ExemplarLabelsPage({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo = '' } = await searchParams;
  const labels = (await getExemplarLabels(codigo)) as LabelRow[];
  return <div className="area-page library-label-page">
    <div className="admin-page-header library-label-toolbar"><div><h1 className="admin-page-title">Etiquetas dos exemplares</h1><p className="admin-page-subtitle">Imprima códigos Code 39 e identifique cada exemplar.</p></div><div className="module-grid align-start"><PrintLabelsButton /><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link></div></div>
    <section className="area-section library-label-toolbar"><form method="get" className="admin-form"><label className="profile-form-field"><span>Filtrar pelo código do exemplar</span><input name="codigo" defaultValue={codigo} maxLength={80} className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Filtrar</button></form><p className="text-sm-muted">Mostrando até 300 etiquetas. Códigos com caracteres fora do padrão Code 39 aparecem identificados para correção.</p></section>
    <section className="library-label-print" aria-label="Etiquetas para impressão">{labels.map((label) => <article className="library-label" key={label.id}><strong className="library-label-title">{label.obra?.titulo || 'Obra sem título'}</strong><Barcode value={label.codigo} /><span className="library-label-code">{label.codigo}</span><span className="library-label-location">{label.localizacao || 'Biblioteca GEEF'}</span></article>)}{!labels.length && <p>Nenhum exemplar encontrado.</p>}</section>
  </div>;
}
