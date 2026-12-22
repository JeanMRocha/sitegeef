import Link from 'next/link';
import {
  getBibliotecaAssociacoes,
  getBibliotecaTiposAssociacao,
  updateBibliotecaAssociacaoCirculacao,
  updateBibliotecaAssociacaoStatus,
  updateBibliotecaAssociacaoTipo,
} from '../actions';
import {
  canRenewLibraryAssociation,
  getLibraryAssociationVigency,
  libraryAssociationVigencyLabels,
} from '@/lib/biblioteca/association-vigency';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Associados da Biblioteca - Admin GEEF' };

async function saveAssociationType(id: string, formData: FormData) {
  'use server';
  await updateBibliotecaAssociacaoTipo(id, formData);
}

async function saveAssociationStatus(id: string, formData: FormData) {
  'use server';
  await updateBibliotecaAssociacaoStatus(id, formData);
}

async function saveAssociationCirculation(id: string, formData: FormData) {
  'use server';
  await updateBibliotecaAssociacaoCirculacao(id, formData);
}

type SearchParams = { search?: string };

export default async function AssociadosBibliotecaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { search = '' } = await searchParams;
  const hoje = new Date().toISOString().slice(0, 10);
  const [associacoes, tipos, canOperate] = await Promise.all([
    getBibliotecaAssociacoes(search),
    getBibliotecaTiposAssociacao(true),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Biblioteca</span>
          <h1 className="admin-page-title">Associados</h1>
          <p className="admin-page-subtitle">Adesões da Biblioteca separadas dos vínculos institucionais GEEF.</p>
        </div>
        <div className="module-grid align-start">{canOperate && <><Link href="/admin/biblioteca/associados/nova" className="admin-btn admin-btn-primary">Nova associação</Link><Link href="/admin/biblioteca/associados/importar" className="profile-form-btn profile-form-btn-secondary">Importar CSV</Link><Link href="/admin/biblioteca/associados/tipos" className="profile-form-btn profile-form-btn-secondary">Tipos de associação</Link><Link href={`/api/admin/biblioteca/associados/exportar${search ? `?search=${encodeURIComponent(search)}` : ''}`} className="profile-form-btn profile-form-btn-secondary">Exportar CSV</Link></>}</div>
      </div>

      <section className="area-section">
        <div className="table-surface library-filter-surface">
          <form method="get" className="module-grid align-start">
            <label className="profile-form-field library-search-field">
              <span>Buscar pessoa ou código da carteirinha</span>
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
              <thead><tr><th>Pessoa</th><th>Tipo</th><th>Status</th><th>Circulação</th><th>Início</th><th>Fim</th><th>Observações</th><th>Atualizar</th></tr></thead>
              <tbody>{associacoes.map((item: { id: string; nome: string; status: string; inicio_em: string; fim_em: string | null; observacoes: string | null; tipo_associacao_id: string | null; tipo_associacao_nome: string | null; codigo_cartao: string; circulacao_bloqueada: boolean }) => (
                <tr key={item.id}>
                  <td><strong>{item.nome}</strong></td>
                  <td>
                    {canOperate && <form action={saveAssociationType.bind(null, item.id)} className="module-grid align-start">
                      <select name="tipo_associacao_id" defaultValue={item.tipo_associacao_id ?? ''} className="profile-form-input">
                        <option value="">Sem classificação</option>
                        {tipos.filter((tipo: { id: string; nome: string; ativo: boolean }) => tipo.ativo || tipo.id === item.tipo_associacao_id).map((tipo: { id: string; nome: string; ativo: boolean }) => <option key={tipo.id} value={tipo.id}>{tipo.nome}{tipo.ativo ? '' : ' (inativo)'}</option>)}
                      </select>
                      <button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar tipo</button>
                    </form>}
                  </td>
                  <td>{libraryAssociationVigencyLabels[getLibraryAssociationVigency(item, hoje)]}</td>
                  <td>
                    <strong>{item.circulacao_bloqueada ? 'Bloqueada' : 'Liberada'}</strong>
                    {canOperate && <form action={saveAssociationCirculation.bind(null, item.id)} className="module-grid align-start">
                      <input type="hidden" name="circulacao_bloqueada" value={item.circulacao_bloqueada ? 'false' : 'true'} />
                      <button type="submit" className="profile-form-btn profile-form-btn-secondary" disabled={getLibraryAssociationVigency(item, hoje) !== 'vigente'}>
                        {item.circulacao_bloqueada ? 'Liberar circulação' : 'Bloquear circulação'}
                      </button>
                    </form>}
                  </td>
                  <td>{item.inicio_em}</td>
                  <td>{item.fim_em || '—'}</td>
                  <td>{item.observacoes || '—'}</td>
                  <td>
                    <Link href={`/admin/biblioteca/associados/${item.id}/carteirinha`} className="profile-form-btn profile-form-btn-secondary">Carteirinha · {item.codigo_cartao}</Link>
                    <Link href={`/admin/biblioteca/associados/${item.id}/historico`} className="profile-form-btn profile-form-btn-secondary">Histórico</Link>
                    {canOperate && canRenewLibraryAssociation(item, hoje)
                      && <Link href={`/admin/biblioteca/associados/${item.id}/renovar`} className="profile-form-btn profile-form-btn-secondary">Nova vigência</Link>}
                    {canOperate && <form action={saveAssociationStatus.bind(null, item.id)} className="module-grid align-start">
                      <select name="status" defaultValue={item.status} className="profile-form-input">
                        <option value="ativo">Ativo</option><option value="suspenso">Suspenso</option><option value="encerrado">Encerrado</option>
                      </select>
                      <button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar</button>
                    </form>}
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
