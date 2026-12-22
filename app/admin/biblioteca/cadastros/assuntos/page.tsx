import Link from 'next/link';
import { getSubjectRelations, setSubjectRelation } from './actions';

export const metadata = { title: 'Relações entre assuntos - Biblioteca GEEF' };

const relationNames: Record<string, string> = {
  mais_amplo: 'Termo mais amplo',
  relacionado: 'Termo relacionado',
  ver_tambem: 'Ver também',
  equivalente: 'Termo equivalente',
};

export default async function SubjectRelationsPage() {
  const { subjects, relations } = await getSubjectRelations();
  async function create(formData: FormData) { 'use server'; await setSubjectRelation(formData, true); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Relações entre assuntos</h1><p className="admin-page-subtitle">Organize o vocabulário do catálogo com hierarquia e referências cruzadas.</p></div><Link href="/admin/biblioteca/cadastros" className="profile-form-btn profile-form-btn-secondary">Voltar aos cadastros</Link></div>
    <section className="area-section"><h2>Adicionar relação</h2>
      {subjects.length < 2 ? <p>Cadastre pelo menos dois assuntos ativos antes de criar relações.</p> : <form action={create} className="admin-form module-grid align-start">
        <label className="profile-form-field"><span>Assunto</span><select name="assunto_id" required className="profile-form-input"><option value="">Selecione</option>{subjects.map((subject: any) => <option key={subject.id} value={subject.id}>{subject.nome}</option>)}</select></label>
        <label className="profile-form-field"><span>Relação</span><select name="tipo" className="profile-form-input"><option value="mais_amplo">Termo mais amplo</option><option value="relacionado">Termo relacionado</option><option value="ver_tambem">Ver também</option><option value="equivalente">Termo equivalente</option></select></label>
        <label className="profile-form-field"><span>Outro assunto</span><select name="relacionado_id" required className="profile-form-input"><option value="">Selecione</option>{subjects.map((subject: any) => <option key={subject.id} value={subject.id}>{subject.nome}</option>)}</select></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar relação</button>
      </form>}
      <p className="text-sm-muted">A relação “Termo mais amplo” liga um assunto específico ao seu assunto-pai. “Termo relacionado”, “Ver também” e “Termo equivalente” são bidirecionais. A busca pública considera termos equivalentes; ciclos hierárquicos não são aceitos.</p>
    </section>
    <section className="area-section"><h2>Relações registradas</h2><div className="table-surface"><table className="admin-table"><thead><tr><th>Assunto</th><th>Relação</th><th>Outro assunto</th><th>Ação</th></tr></thead><tbody>
      {relations.map((relation: any) => <tr key={relation.id}><td>{relation.origem?.nome ?? 'Assunto indisponível'}</td><td>{relationNames[relation.tipo] ?? relation.tipo}</td><td>{relation.destino?.nome ?? 'Assunto indisponível'}</td><td><form action={async (formData: FormData) => { 'use server'; await setSubjectRelation(formData, false); }}><input type="hidden" name="assunto_id" value={relation.assunto_id} /><input type="hidden" name="relacionado_id" value={relation.relacionado_id} /><input type="hidden" name="tipo" value={relation.tipo} /><button type="submit" className="profile-form-btn profile-form-btn-secondary">Remover</button></form></td></tr>)}
      {!relations.length && <tr><td colSpan={4}>Nenhuma relação cadastrada.</td></tr>}
    </tbody></table></div></section>
  </div>;
}
