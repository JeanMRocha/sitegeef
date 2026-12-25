import Link from 'next/link';
import { createSerialFrequency, getSerialFrequencies, setSerialFrequencyActive, updateSerialFrequency } from './actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Periodicidades de periódicos - Biblioteca GEEF' };

export default async function SerialFrequenciesPage() {
  const [frequencies, canOperate] = await Promise.all([
    getSerialFrequencies(),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  async function create(formData: FormData) { 'use server'; await createSerialFrequency(formData); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Periodicidades de periódicos</h1><p className="admin-page-subtitle">Defina calendários para previsão de fascículos na Biblioteca GEEF.</p></div><Link href="/admin/biblioteca/seriados" className="profile-form-btn profile-form-btn-secondary">Voltar aos periódicos</Link></div>
    {canOperate && <section className="area-section"><h2>Adicionar periodicidade</h2><form action={create} className="admin-form module-grid align-start">
      <label className="profile-form-field"><span>Código</span><input name="codigo" required minLength={2} maxLength={40} pattern="[a-z][a-z0-9_]{1,39}" placeholder="a_cada_10_dias" className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={80} className="profile-form-input" /></label>
      <label className="profile-form-field"><span>Unidade</span><select name="unidade" className="profile-form-input"><option value="dia">Dias</option><option value="semana">Semanas</option><option value="mes">Meses</option><option value="ano">Anos</option></select></label>
      <label className="profile-form-field"><span>Quantidade</span><input type="number" name="quantidade" min="1" max="365" defaultValue="10" required className="profile-form-input" /></label>
      <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar</button>
    </form></section>}
    <section className="area-section"><h2>Periodicidades cadastradas</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Código</th><th>Configuração</th><th>Estado</th><th>Ação</th></tr></thead><tbody>
      {frequencies.map((frequency) => <tr key={frequency.codigo}><td><code>{frequency.codigo}</code>{frequency.sistema && <p className="text-xs-muted">Sistema</p>}</td><td>{canOperate ? <form action={async (formData: FormData) => { 'use server'; await updateSerialFrequency(frequency.codigo, formData); }} className="module-grid align-start"><label className="profile-form-field"><span>Nome</span><input name="nome" defaultValue={frequency.nome} required minLength={2} maxLength={80} className="profile-form-input" /></label><label className="profile-form-field"><span>Unidade</span><select name="unidade" defaultValue={frequency.unidade} disabled={frequency.sistema || frequency.em_uso} className="profile-form-input"><option value="dia">Dias</option><option value="semana">Semanas</option><option value="mes">Meses</option><option value="ano">Anos</option></select></label><label className="profile-form-field"><span>Quantidade</span><input type="number" name="quantidade" min="1" max="365" defaultValue={frequency.quantidade} disabled={frequency.sistema || frequency.em_uso} required className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar</button></form> : <>{frequency.nome} · {frequency.quantidade} {frequency.unidade}</>}{frequency.em_uso && <p className="text-xs-muted">Unidade e quantidade bloqueadas enquanto houver assinaturas vinculadas.</p>}</td><td>{frequency.ativo ? 'Ativa' : 'Inativa'}</td><td>{frequency.sistema ? 'Padrão do sistema' : canOperate ? <form action={async () => { 'use server'; await setSerialFrequencyActive(frequency.codigo, !frequency.ativo); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">{frequency.ativo ? 'Desativar' : 'Reativar'}</button></form> : '—'}</td></tr>)}
      {!frequencies.length && <tr><td colSpan={4}>Nenhuma periodicidade cadastrada.</td></tr>}
    </tbody></table></div><p className="text-sm-muted">A quantidade é multiplicada pelo campo Intervalo da assinatura. Situações com assinaturas vinculadas não podem ser desativadas nem ter o calendário alterado.</p></section>
  </div>;
}
