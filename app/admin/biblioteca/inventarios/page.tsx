import Link from 'next/link';
import { iniciarInventario, listarInventarios } from './actions';
import { BibliotecaInventoryFilterError, type BibliotecaInventoryFilters } from '@/lib/biblioteca/inventory-filters';
import { getCatalogReferences } from '../cadastros/actions';
import { getSituacoesExemplares } from '../situacoes/actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Inventário do acervo - Biblioteca GEEF' };

function historyHref(filters: BibliotecaInventoryFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.state) params.set('state', filters.state);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (page > 1) params.set('page', String(page));
  return `/admin/biblioteca/inventarios${params.size ? `?${params}` : ''}`;
}

export default async function InventariosPage({ searchParams }: { searchParams: Promise<BibliotecaInventoryFilters> }) {
  const filters = await searchParams;
  const [references, situacoes, canOperate] = await Promise.all([
    getCatalogReferences(),
    getSituacoesExemplares(),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const situationLabels = Object.fromEntries(situacoes.map((situacao) => [situacao.codigo, situacao.nome]));
  let history = { inventarios: [] as Awaited<ReturnType<typeof listarInventarios>>['inventarios'], total: 0, page: 1, pageSize: 20 };
  let filterError = '';
  try {
    history = await listarInventarios(filters);
  } catch (error) {
    if (!(error instanceof BibliotecaInventoryFilterError)) throw error;
    filterError = error.message;
  }
  const { inventarios } = history;
  const totalPages = Math.max(1, Math.ceil(history.total / history.pageSize));
  async function create(formData: FormData) {
    'use server';
    const { redirect } = await import('next/navigation');
    redirect(`/admin/biblioteca/inventarios/${await iniciarInventario(formData)}`);
  }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Inventário do acervo</h1><p className="admin-page-subtitle">Confira os exemplares por código; ausências ficam para revisão.</p></div><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link></div>
    {canOperate && <section className="area-section"><h2>Iniciar inventário</h2><form action={create} className="admin-form">
      <label className="profile-form-field"><span>Nome da sessão</span><input name="titulo" required minLength={2} maxLength={160} className="profile-form-input" placeholder="Ex.: Inventário geral 2026" /></label>
      <div className="module-grid align-start"><label className="profile-form-field"><span>Localização (opcional)</span><select name="localizacao_id" className="profile-form-input"><option value="">Todas</option>{references.localizacoes.filter((item) => item.ativo).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</select></label>
      <label className="profile-form-field"><span>Assunto / categoria (opcional)</span><select name="assunto_id" className="profile-form-input"><option value="">Todos</option>{references.assuntos.filter((item) => item.ativo).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</select></label></div>
      <label className="profile-form-field"><span>Situação do exemplar (opcional)</span><select name="situacao_exemplar" className="profile-form-input"><option value="">Todas</option>{situacoes.map((situation) => <option key={situation.codigo} value={situation.codigo}>{situation.nome}</option>)}</select></label>
      <label className="profile-form-field"><span>Observação</span><textarea name="observacao" maxLength={2000} className="profile-form-input" /></label>
      <button className="profile-form-btn profile-form-btn-primary" type="submit">Criar snapshot e começar</button>
    </form></section>}
    <section className="area-section"><h2>Histórico</h2><form method="get" className="module-grid align-start">
      <label className="profile-form-field"><span>Estado</span><select name="state" defaultValue={filters.state ?? ''} className="profile-form-input"><option value="">Todos</option><option value="em_andamento">Em andamento</option><option value="concluido">Concluído</option><option value="cancelado">Cancelado</option></select></label>
      <label className="profile-form-field"><span>Iniciado a partir de</span><input type="date" name="from" defaultValue={filters.from} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Iniciado até</span><input type="date" name="to" defaultValue={filters.to} className="profile-form-input" /></label>
      <button type="submit" className="profile-form-btn profile-form-btn-secondary">Filtrar histórico</button><Link href="/admin/biblioteca/inventarios" className="profile-form-btn profile-form-btn-secondary">Limpar filtros</Link>
    </form>
    {filterError && <p role="alert" className="text-sm-muted">{filterError}</p>}
    {!filterError && <p className="text-sm-muted">{history.total} sessão(ões) encontradas · Página {history.page} de {totalPages}.</p>}
    <div className="table-surface"><table className="admin-table"><thead><tr><th>Inventário</th><th>Iniciado</th><th>Escopo</th><th>Exemplares</th><th>Estado</th><th>Ação</th></tr></thead><tbody>
      {inventarios.map((item) => <tr key={item.id}><td><strong>{item.titulo}</strong></td><td>{new Date(item.iniciado_em).toLocaleString('pt-BR')}</td><td>{[references.localizacoes.find((row) => row.id === item.localizacao_id)?.nome, references.assuntos.find((row) => row.id === item.assunto_id)?.nome, item.situacao_exemplar ? situationLabels[item.situacao_exemplar] ?? item.situacao_exemplar : null].filter(Boolean).join(' · ') || 'Acervo completo'}</td><td>{item.total_snapshot}</td><td>{item.estado === 'em_andamento' ? 'Em andamento' : item.estado === 'concluido' ? 'Concluído' : 'Cancelado'}</td><td><Link href={`/admin/biblioteca/inventarios/${item.id}`} className="profile-form-btn profile-form-btn-secondary">Abrir</Link></td></tr>)}
      {!inventarios.length && <tr><td colSpan={6}>{filterError ? 'Ajuste os filtros para consultar o histórico.' : 'Nenhum inventário corresponde aos filtros.'}</td></tr>}
    </tbody></table></div>
    {totalPages > 1 && <nav className="page-pagination" aria-label="Paginação do histórico"><Link aria-disabled={history.page <= 1} href={historyHref(filters, Math.max(1, history.page - 1))} className="profile-form-btn profile-form-btn-secondary">Anterior</Link><span className="page-pagination-label">Página {history.page} de {totalPages}</span><Link aria-disabled={history.page >= totalPages} href={historyHref(filters, Math.min(totalPages, history.page + 1))} className="profile-form-btn profile-form-btn-secondary">Próxima</Link></nav>}</section>
  </div>;
}
