import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import {
  createBibliotecaTipoAssociacao,
  getBibliotecaTiposAssociacao,
  setBibliotecaTipoAssociacaoActive,
} from '../../actions';

export const metadata = { title: 'Tipos de associação da Biblioteca - Admin GEEF' };

export default async function TiposAssociacaoBibliotecaPage() {
  const tipos = await getBibliotecaTiposAssociacao(true);

  async function create(formData: FormData) {
    'use server';
    const result = await createBibliotecaTipoAssociacao(formData);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/associados/tipos', {
      variant: result.success ? 'success' : 'error',
      message: result.success ? 'Tipo de associação salvo.' : 'Não foi possível salvar o tipo de associação.',
    }));
  }

  async function toggle(id: string, active: boolean) {
    'use server';
    await setBibliotecaTipoAssociacaoActive(id, active);
    redirect('/admin/biblioteca/associados/tipos');
  }

  return <div className="area-page">
    <div className="admin-page-header">
      <div><span className="admin-dashboard-kicker">Biblioteca</span><h1 className="admin-page-title">Tipos de associação</h1><p className="admin-page-subtitle">Classificações locais da Biblioteca; não alteram vínculos institucionais do GEEF.</p></div>
      <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar a associados</Link>
    </div>
    <section className="area-section">
      <h2>Novo tipo</h2>
      <form action={create} className="admin-form module-grid align-start">
        <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={120} className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Descrição opcional</span><input name="descricao" maxLength={500} className="profile-form-input" /></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar tipo</button>
      </form>
    </section>
    <section className="area-section">
      <div className="table-surface"><table className="admin-table">
        <thead><tr><th>Nome</th><th>Descrição</th><th>Estado</th><th>Ação</th></tr></thead>
        <tbody>{tipos.map((tipo: { id: string; nome: string; descricao: string | null; ativo: boolean }) => <tr key={tipo.id}>
          <td><strong>{tipo.nome}</strong></td><td>{tipo.descricao || '—'}</td><td>{tipo.ativo ? 'Ativo' : 'Inativo'}</td>
          <td><form action={toggle.bind(null, tipo.id, !tipo.ativo)}><button type="submit" className="profile-form-btn profile-form-btn-secondary">{tipo.ativo ? 'Desativar' : 'Reativar'}</button></form></td>
        </tr>)}
        {!tipos.length && <tr><td colSpan={4}>Nenhum tipo configurado.</td></tr>}</tbody>
      </table></div>
      <p className="text-sm-muted">Desativar um tipo preserva classificações históricas. Os tipos não definem preço, prazo ou elegibilidade para empréstimo.</p>
    </section>
  </div>;
}
