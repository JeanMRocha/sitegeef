import Link from 'next/link';
import { addBibliotecaDataFechada, getBibliotecaConfiguracoes, getBibliotecaDatasFechadas, removeBibliotecaDataFechada, saveBibliotecaConfiguracoes } from '../actions';

export const metadata = { title: 'Regras de empréstimo - Biblioteca GEEF' };

async function saveRules(formData: FormData) {
  'use server';
  await saveBibliotecaConfiguracoes({
    prazo_padrao_dias: Number(formData.get('prazo_padrao_dias')),
    max_renovacoes: Number(formData.get('max_renovacoes')),
    limite_emprestimos_pessoa: Number(formData.get('limite_emprestimos_pessoa')),
    exige_associacao_ativa: formData.get('exige_associacao_ativa') === 'on',
    multa_atraso_dia: Number(formData.get('multa_atraso_dia')),
    multa_atraso_maxima: Number(formData.get('multa_atraso_maxima')),
  });
}

async function addClosure(formData: FormData) {
  'use server';
  await addBibliotecaDataFechada(String(formData.get('data') ?? ''), String(formData.get('motivo') ?? ''));
}

export default async function BibliotecaRegrasPage() {
  const [settings, closedDates] = await Promise.all([getBibliotecaConfiguracoes(), getBibliotecaDatasFechadas()]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Regras de empréstimo</h1>
          <p className="admin-page-subtitle">Configure os prazos e a elegibilidade da Biblioteca.</p>
        </div>
      </div>
      <section className="admin-card form-panel-centered-sm">
        <form action={saveRules}>
          <div className="admin-form-group">
            <label htmlFor="prazo_padrao_dias">Prazo padrão (dias)</label>
            <input id="prazo_padrao_dias" name="prazo_padrao_dias" type="number" min="1" max="365" required defaultValue={settings.prazo_padrao_dias} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="max_renovacoes">Renovações permitidas</label>
            <input id="max_renovacoes" name="max_renovacoes" type="number" min="0" max="20" required defaultValue={settings.max_renovacoes} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="limite_emprestimos_pessoa">Limite de empréstimos simultâneos por pessoa (0 = sem limite)</label>
            <input id="limite_emprestimos_pessoa" name="limite_emprestimos_pessoa" type="number" min="0" max="100" required defaultValue={settings.limite_emprestimos_pessoa ?? 0} />
          </div>
          <label className="admin-form-group">
            <input name="exige_associacao_ativa" type="checkbox" defaultChecked={settings.exige_associacao_ativa} />
            Exigir associação ativa à Biblioteca para novos empréstimos e renovações
          </label>
          <div className="admin-form-group">
            <label htmlFor="multa_atraso_dia">Multa por dia de atraso (R$)</label>
            <input id="multa_atraso_dia" name="multa_atraso_dia" type="number" min="0" step="0.01" required defaultValue={settings.multa_atraso_dia} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="multa_atraso_maxima">Multa máxima por empréstimo (R$; 0 = sem teto)</label>
            <input id="multa_atraso_maxima" name="multa_atraso_maxima" type="number" min="0" step="0.01" required defaultValue={settings.multa_atraso_maxima} />
          </div>
          <p className="text-sm-muted">Padrões iniciais: prazo de 14 dias, uma renovação, sem teto de empréstimos simultâneos e associação não obrigatória. Confirme os valores com a instituição antes de aplicar sua política definitiva.</p>
          <div className="form-actions-row">
            <button type="submit" className="admin-btn admin-btn-primary">Salvar regras</button>
            <Link href="/admin/biblioteca" className="admin-btn admin-btn-secondary">Voltar à Biblioteca</Link>
          </div>
        </form>
      </section>
      <section className="area-section">
        <h2>Calendário de fechamentos</h2>
        <p className="text-sm-muted">Registre datas em que a Biblioteca não recebe devoluções. Se um empréstimo vencer em uma data registrada, o prazo será prorrogado para o próximo dia sem fechamento. Fins de semana não são presumidos.</p>
        <form action={addClosure} className="admin-form module-grid align-start">
          <label className="profile-form-field"><span>Data</span><input type="date" name="data" min={today} required /></label>
          <label className="profile-form-field"><span>Motivo</span><input name="motivo" minLength={3} maxLength={200} required className="profile-form-input" /></label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar fechamento</button>
        </form>
        <div className="table-surface">
          <table className="admin-table">
            <thead><tr><th>Data</th><th>Motivo</th><th>Ação</th></tr></thead>
            <tbody>
              {closedDates.map((closure) => <tr key={closure.data}>
                <td>{new Date(`${closure.data}T12:00:00`).toLocaleDateString('pt-BR')}</td>
                <td>{closure.motivo}</td>
                <td><form action={async () => { 'use server'; await removeBibliotecaDataFechada(closure.data); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">Remover</button></form></td>
              </tr>)}
            </tbody>
          </table>
          {closedDates.length === 0 && <p className="text-sm-muted">Nenhum fechamento futuro cadastrado.</p>}
        </div>
      </section>
    </div>
  );
}
