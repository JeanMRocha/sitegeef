import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getObraById } from '../../actions';
import { addCatalogIdentifier, deleteCatalogIdentifier, getCatalogIdentifiers } from '../../cadastros/actions';
import { catalogIdentifierLabels, catalogIdentifierTypes } from '@/lib/biblioteca/catalog-identifiers';

export const metadata = { title: 'Identificadores bibliográficos - Biblioteca GEEF' };

export default async function CatalogIdentifiersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const obra = await getObraById(id);
  if (!obra) notFound();
  const identifiers = await getCatalogIdentifiers(id);
  async function add(formData: FormData) { 'use server'; await addCatalogIdentifier(id, formData); redirect(`/admin/biblioteca/${id}/identificadores`); }
  async function remove(formData: FormData) { 'use server'; await deleteCatalogIdentifier(id, String(formData.get('identifierId') ?? '')); redirect(`/admin/biblioteca/${id}/identificadores`); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Identificadores bibliográficos</h1><p className="admin-page-subtitle">{obra.titulo}</p></div><Link href={`/admin/biblioteca/${id}`} className="profile-form-btn profile-form-btn-secondary">Voltar à obra</Link></div>
    <section className="area-section"><h2>Adicionar identificador</h2><form action={add} className="admin-form module-grid align-start">
      <label className="profile-form-field"><span>Tipo</span><select name="tipo" required className="profile-form-input">{catalogIdentifierTypes.map((type) => <option key={type} value={type}>{catalogIdentifierLabels[type]}</option>)}</select></label>
      <label className="profile-form-field"><span>Valor</span><input name="valor" required minLength={2} maxLength={200} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Observação (opcional)</span><input name="observacao" maxLength={300} className="profile-form-input" /></label>
      <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar identificador</button>
    </form><p className="text-sm-muted">Valores são normalizados para evitar duplicidades por pontuação e caixa dentro do mesmo tipo. O ISBN principal da obra continua no formulário de edição.</p></section>
    <section className="area-section"><h2>Identificadores cadastrados</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Tipo</th><th>Valor</th><th>Observação</th><th>Ação</th></tr></thead><tbody>
      {identifiers.map((item) => <tr key={item.id}><td>{catalogIdentifierLabels[item.tipo]}</td><td><strong>{item.valor}</strong></td><td>{item.observacao || '—'}</td><td><form action={remove}><input type="hidden" name="identifierId" value={item.id} /><button type="submit" className="profile-form-btn profile-form-btn-secondary">Remover</button></form></td></tr>)}
      {!identifiers.length && <tr><td colSpan={4}>Nenhum identificador alternativo cadastrado.</td></tr>}
    </tbody></table></div></section>
  </div>;
}
