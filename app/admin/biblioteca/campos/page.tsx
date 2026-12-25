import Link from 'next/link';
import { createCustomCatalogField, listCustomCatalogFields, updateCustomCatalogFieldVisibility } from './actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Campos personalizados - Biblioteca GEEF' };

const labels: Record<string, string> = {
  texto: 'Texto', numero: 'Número', data: 'Data', url: 'URL', selecao: 'Lista de opções', booleano: 'Sim ou não',
};

export default async function CustomCatalogFieldsPage() {
  const [fields, canOperate] = await Promise.all([
    listCustomCatalogFields(),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Campos bibliográficos personalizados</h1><p className="admin-page-subtitle">Defina informações próprias da Biblioteca para o catálogo e escolha quais aparecem no OPAC.</p></div><Link href="/admin/biblioteca/cadastros" className="profile-form-btn profile-form-btn-secondary">Cadastros do catálogo</Link></div>
    {canOperate && <section className="area-section">
      <h2>Novo campo</h2>
      <form action={createCustomCatalogField} className="admin-form grid-auto-300">
        <label className="profile-form-field"><span>Nome</span><input name="nome" minLength={2} maxLength={120} required className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Tipo de valor</span><select name="tipo" className="profile-form-input"><option value="texto">Texto</option><option value="numero">Número</option><option value="data">Data</option><option value="url">URL</option><option value="selecao">Lista de opções</option><option value="booleano">Sim ou não</option></select></label>
        <label className="profile-form-field"><span>Opções (uma por linha; para lista de opções)</span><textarea name="opcoes" rows={4} maxLength={6500} className="profile-input" /></label>
        <label className="profile-form-field"><span><input type="checkbox" name="exibir_no_opac" defaultChecked /> Exibir publicamente no OPAC</span></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Criar campo</button>
      </form>
    </section>}
    <section className="area-section">
      <h2>Campos existentes</h2>
      <div className="table-surface"><table className="admin-table"><thead><tr><th>Campo</th><th>Tipo</th><th>Opções</th><th>OPAC</th><th>Estado</th><th>Ações</th></tr></thead><tbody>
        {fields.map((field) => <tr key={field.id}><td><strong>{field.nome}</strong></td><td>{labels[field.tipo]}</td><td>{field.opcoes.join(' · ') || '—'}</td><td>{field.exibir_no_opac ? 'Visível' : 'Interno'}</td><td>{field.ativo ? 'Ativo' : 'Inativo'}</td><td>{canOperate ? <div className="module-grid">
          <form action={async () => { 'use server'; await updateCustomCatalogFieldVisibility(field.id, !field.ativo, field.exibir_no_opac); }}><button className="profile-form-btn profile-form-btn-secondary">{field.ativo ? 'Desativar' : 'Reativar'}</button></form>
          <form action={async () => { 'use server'; await updateCustomCatalogFieldVisibility(field.id, field.ativo, !field.exibir_no_opac); }}><button className="profile-form-btn profile-form-btn-secondary">{field.exibir_no_opac ? 'Ocultar no OPAC' : 'Exibir no OPAC'}</button></form>
        </div> : '—'}</td></tr>)}
        {!fields.length && <tr><td colSpan={6}>Nenhum campo personalizado foi criado.</td></tr>}
      </tbody></table></div>
      <p className="text-sm-muted">Desativar ou ocultar preserva os valores salvos nas obras. Tipos e opções ficam fixos após a criação; para mudar a estrutura, crie outro campo e desative o anterior.</p>
    </section>
  </div>;
}
