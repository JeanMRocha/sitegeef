import Link from 'next/link';
import { getWorkSubjects, setWorkSubjects } from './actions';

export const metadata = { title: 'Assuntos da obra - Biblioteca GEEF' };

export default async function WorkSubjectsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { work, subjects, assignments } = await getWorkSubjects(id);
  const selected = new Map(assignments.map((assignment: any) => [assignment.assunto_id, assignment.principal]));
  async function save(formData: FormData) { 'use server'; await setWorkSubjects(id, formData); }
  return <div className="area-page">
    <div className="admin-page-header"><div><h1 className="admin-page-title">Assuntos da obra</h1><p className="admin-page-subtitle">{work.titulo}</p></div><Link href={`/admin/biblioteca/${id}`} className="profile-form-btn profile-form-btn-secondary">Voltar à obra</Link></div>
    <section className="area-section"><h2>Assuntos atribuídos</h2><p>Marque todos os assuntos que descrevem esta obra. O primeiro assunto selecionado permanece como categoria principal nos campos legados.</p>
      <form action={save} className="admin-form">
        <fieldset className="module-grid align-start"><legend>Vocabulário controlado</legend>
          {subjects.map((subject: any) => <label key={subject.id} className="profile-form-field"><span><input type="checkbox" name="assunto_id" value={subject.id} defaultChecked={selected.has(subject.id)} disabled={!subject.ativo && !selected.has(subject.id)} /> {subject.nome}{!subject.ativo ? ' (inativo)' : ''}</span><span><input type="radio" name="assunto_principal_id" value={subject.id} defaultChecked={Boolean(selected.get(subject.id))} disabled={!subject.ativo && !selected.has(subject.id)} /> Principal</span></label>)}
          {!subjects.length && <p>Nenhum assunto cadastrado.</p>}
        </fieldset>
        <div className="form-actions-row"><button type="submit" className="profile-form-btn profile-form-btn-primary">Salvar assuntos</button></div>
      </form>
    </section>
  </div>;
}
