import Link from 'next/link';
import { iniciarInventario, listarInventarios } from './actions';

export const metadata = { title: 'Inventário do acervo - Biblioteca GEEF' };

export default async function InventariosPage() {
  const inventarios = await listarInventarios();
  async function create(formData: FormData) {
    'use server';
    const { redirect } = await import('next/navigation');
    redirect(`/admin/biblioteca/inventarios/${await iniciarInventario(formData)}`);
  }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Inventário do acervo</h1><p className="admin-page-subtitle">Confira os exemplares por código; ausências ficam para revisão.</p></div><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link></div>
    <section className="area-section"><h2>Iniciar inventário</h2><form action={create} className="admin-form">
      <label className="profile-form-field"><span>Nome da sessão</span><input name="titulo" required minLength={2} maxLength={160} className="profile-form-input" placeholder="Ex.: Inventário geral 2026" /></label>
      <label className="profile-form-field"><span>Observação</span><textarea name="observacao" maxLength={2000} className="profile-form-input" /></label>
      <button className="profile-form-btn profile-form-btn-primary" type="submit">Criar snapshot e começar</button>
    </form></section>
    <section className="area-section"><h2>Histórico</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Inventário</th><th>Iniciado</th><th>Exemplares</th><th>Estado</th><th>Ação</th></tr></thead><tbody>
      {inventarios.map((item) => <tr key={item.id}><td><strong>{item.titulo}</strong></td><td>{new Date(item.iniciado_em).toLocaleString('pt-BR')}</td><td>{item.total_snapshot}</td><td>{item.estado === 'em_andamento' ? 'Em andamento' : item.estado === 'concluido' ? 'Concluído' : 'Cancelado'}</td><td><Link href={`/admin/biblioteca/inventarios/${item.id}`} className="profile-form-btn profile-form-btn-secondary">Abrir</Link></td></tr>)}
      {!inventarios.length && <tr><td colSpan={5}>Nenhum inventário iniciado.</td></tr>}
    </tbody></table></div></section>
  </div>;
}
