import Link from 'next/link';
import { createSituacaoExemplar, getSituacoesExemplares, setSituacaoExemplarActive, updateSituacaoExemplar } from './actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Situações de exemplares - Biblioteca GEEF' };

export default async function SituacoesExemplaresPage() {
  const [situacoes, canOperate] = await Promise.all([
    getSituacoesExemplares({ includeInactive: true }),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  async function create(formData: FormData) { 'use server'; await createSituacaoExemplar(formData); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Situações de exemplares</h1><p className="admin-page-subtitle">Configure bloqueio de empréstimo e participação no inventário.</p></div><Link href="/admin/biblioteca/cadastros" className="profile-form-btn profile-form-btn-secondary">Voltar aos cadastros</Link></div>
    {canOperate && <section className="area-section"><h2>Adicionar situação</h2>
      <form action={create} className="admin-form module-grid align-start">
        <label className="profile-form-field"><span>Código único</span><input name="codigo" required minLength={2} maxLength={32} pattern="[a-z][a-z0-9_]{1,31}" placeholder="em_reparo" className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={60} className="profile-form-input" /></label>
        <label className="profile-form-field"><span><input type="checkbox" name="impede_emprestimo" /> Impede empréstimo</span></label>
        <label className="profile-form-field"><span><input type="checkbox" name="ignorar_inventario" /> Ignorar no inventário</span></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar</button>
      </form>
    </section>}
    <section className="area-section"><h2>Regras cadastradas</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Código</th><th>Nome</th><th>Empréstimo</th><th>Inventário</th><th>Estado</th><th>Ação</th></tr></thead><tbody>
      {situacoes.map((situacao) => <tr key={situacao.codigo}><td><code>{situacao.codigo}</code>{situacao.sistema ? <p className="text-xs-muted">Sistema</p> : null}</td><td colSpan={2}>{canOperate ? <form action={async (formData: FormData) => { 'use server'; await updateSituacaoExemplar(situacao.codigo, formData); }} className="module-grid align-start"><label className="profile-form-field"><span>Nome</span><input name="nome" defaultValue={situacao.nome} required minLength={2} maxLength={60} className="profile-form-input" /></label>{situacao.sistema ? <span>{situacao.impede_emprestimo ? 'Empréstimo bloqueado' : 'Empréstimo permitido'}</span> : <><label className="profile-form-field"><span><input type="checkbox" name="impede_emprestimo" defaultChecked={situacao.impede_emprestimo} /> Impede empréstimo</span></label><label className="profile-form-field"><span><input type="checkbox" name="ignorar_inventario" defaultChecked={situacao.ignorar_inventario} /> Ignorar no inventário</span></label></>}<button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar</button></form> : <>{situacao.nome} · {situacao.impede_emprestimo ? 'Empréstimo bloqueado' : 'Empréstimo permitido'}</>}</td><td>{situacao.ignorar_inventario ? 'Ignorada' : 'Incluída'}</td><td>{situacao.ativo ? 'Ativa' : 'Inativa'}</td><td>{situacao.sistema ? 'Padrão do sistema' : canOperate ? <form action={async () => { 'use server'; await setSituacaoExemplarActive(situacao.codigo, !situacao.ativo); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">{situacao.ativo ? 'Desativar' : 'Reativar'}</button></form> : '—'}</td></tr>)}
      {!situacoes.length && <tr><td colSpan={6}>Nenhuma situação cadastrada.</td></tr>}
    </tbody></table></div><p className="text-sm-muted">As situações emprestado e reservado são alteradas pelos fluxos de circulação e não podem ser selecionadas na importação ou edição do acervo.</p></section>
  </div>;
}
