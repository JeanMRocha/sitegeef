import Link from 'next/link';
import { getBibliotecaAssociacoes, updateBibliotecaAssociacaoStatus } from '../actions';

export const metadata = { title: 'Associados da Biblioteca - Admin GEEF' };

type SearchParams = { search?: string };

export default async function AssociadosBibliotecaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { search = '' } = await searchParams;
  const associacoes = await getBibliotecaAssociacoes(search);

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Biblioteca</span>
          <h1 className="admin-page-title">Associados</h1>
          <p className="admin-page-subtitle">Adesões da Biblioteca separadas dos vínculos institucionais GEEF.</p>
        </div>
        <Link href="/admin/biblioteca/associados/nova" className="admin-btn admin-btn-primary">Nova associação</Link>
      </div>

      <section className="area-section">
        <div className="table-surface library-filter-surface">
          <form method="get" className="module-grid align-start">
            <label className="profile-form-field library-search-field">
              <span>Buscar pessoa</span>
              <input name="search" defaultValue={search} className="profile-form-input" />
            </label>
            <button className="profile-form-btn profile-form-btn-secondary" type="submit">Buscar</button>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="table-surface">
          {associacoes.length === 0 ? <div className="area-empty"><p>Nenhuma associação encontrada.</p></div> : (
            <table className="admin-table">
              <thead><tr><th>Pessoa</th><th>Status</th><th>Início</th><th>Fim</th><th>Observações</th><th>Atualizar</th></tr></thead>
              <tbody>{associacoes.map((item: any) => (
                <tr key={item.id}>
                  <td><strong>{item.nome}</strong></td>
                  <td>{item.status}</td>
                  <td>{item.inicio_em}</td>
                  <td>{item.fim_em || '—'}</td>
                  <td>{item.observacoes || '—'}</td>
                  <td>
                    <form action={async (formData: FormData) => {
                      'use server';
                      await updateBibliotecaAssociacaoStatus(item.id, formData);
                    }} className="module-grid align-start">
                      <select name="status" defaultValue={item.status} className="profile-form-input">
                        <option value="ativo">Ativo</option><option value="suspenso">Suspenso</option><option value="encerrado">Encerrado</option>
                      </select>
                      <button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar</button>
                    </form>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
