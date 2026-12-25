import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import {
  atualizarStatusTarefaPresidente,
  criarTarefaPresidente,
  getTarefasAdminData,
} from './actions';

export const metadata = {
  title: 'Tarefas dos Tarefeiros - Admin GEEF',
};

async function handleCreate(formData: FormData) {
  'use server';
  const result = await criarTarefaPresidente({
    titulo: String(formData.get('titulo') ?? '').trim(),
    atribuida_para_pessoa_id: String(formData.get('atribuida_para_pessoa_id') ?? '').trim(),
    descricao: String(formData.get('descricao') ?? '').trim() || undefined,
    departamento_id: String(formData.get('departamento_id') ?? '').trim() || undefined,
    departamento_funcao_id: String(formData.get('departamento_funcao_id') ?? '').trim() || undefined,
    prioridade: String(formData.get('prioridade') ?? 'media'),
    prazo: String(formData.get('prazo') ?? '').trim() || undefined,
  });
  redirect(
    buildFlashNoticeUrl('/admin/tarefas', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleStatus(formData: FormData) {
  'use server';
  const tarefaId = String(formData.get('tarefa_id') ?? '');
  const status = String(formData.get('status') ?? '');
  const result = await atualizarStatusTarefaPresidente(tarefaId, status);
  redirect(
    buildFlashNoticeUrl('/admin/tarefas', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

export default async function TarefasAdminPage() {
  const { tarefas, pessoas, departamentos, funcoes } = await getTarefasAdminData();

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Governança • Presidência</span>
          <h1 className="admin-page-title">Tarefas dos Tarefeiros</h1>
          <p className="admin-page-subtitle">
            Atribua tarefas aos trabalhadores cadastrados, vinculando departamento base FEB e função.
          </p>
        </div>
      </div>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <h2 className="form-card-title">Nova tarefa</h2>
          <form action={handleCreate}>
            <div className="form-grid-2">
              <div className="admin-form-group">
                <label htmlFor="titulo">Título *</label>
                <input id="titulo" name="titulo" type="text" required minLength={3} className="profile-form-input" placeholder="Ex.: Preparar escala da recepção" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="atribuida_para_pessoa_id">Tarefeiro *</label>
                <select id="atribuida_para_pessoa_id" name="atribuida_para_pessoa_id" required className="profile-form-input" defaultValue="">
                  <option value="" disabled>— Selecione o tarefeiro —</option>
                  {pessoas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}{p.email ? ` (${p.email})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="departamento_id">Departamento (opcional)</label>
                <select id="departamento_id" name="departamento_id" className="profile-form-input" defaultValue="">
                  <option value="">— Nenhum —</option>
                  {departamentos.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nome}{d.codigo_feb ? ` (${d.codigo_feb})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="departamento_funcao_id">Função do departamento (opcional)</label>
                <select id="departamento_funcao_id" name="departamento_funcao_id" className="profile-form-input" defaultValue="">
                  <option value="">— Nenhuma —</option>
                  {funcoes.map((f) => (
                    <option key={f.id} value={f.id}>{f.nome}</option>
                  ))}
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="prioridade">Prioridade</label>
                <select id="prioridade" name="prioridade" className="profile-form-input" defaultValue="media">
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="prazo">Prazo (opcional)</label>
                <input id="prazo" name="prazo" type="date" className="profile-form-input" />
              </div>
            </div>
            <div className="admin-form-group">
              <label htmlFor="descricao">Descrição</label>
              <textarea id="descricao" name="descricao" rows={2} className="profile-form-input" placeholder="Instruções adicionais para o tarefeiro" />
            </div>
            <div className="form-actions-row">
              <button type="submit" className="admin-btn admin-btn-primary">
                Atribuir tarefa
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <div className="atendimento-section-header">
            <h2>Tarefas atribuídas</h2>
            <span className="text-sm-muted">{tarefas.length} registro(s)</span>
          </div>
          {tarefas.length === 0 ? (
            <div className="area-empty"><p>Nenhuma tarefa atribuída ainda.</p></div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tarefa</th>
                    <th>Tarefeiro</th>
                    <th>Departamento / Função</th>
                    <th>Prioridade</th>
                    <th>Prazo</th>
                    <th>Status</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {tarefas.map((t) => {
                    const dept = Array.isArray(t.departamento) ? t.departamento[0] : t.departamento;
                    const func = Array.isArray(t.funcao) ? t.funcao[0] : t.funcao;
                    const person = Array.isArray(t.tarefeiro) ? t.tarefeiro[0] : t.tarefeiro;
                    return (
                      <tr key={t.id}>
                        <td>
                          <strong>{t.titulo}</strong>
                          {t.descricao && <div className="text-sm-muted">{t.descricao}</div>}
                        </td>
                        <td>{person?.nome ?? '—'}</td>
                        <td className="text-sm-muted">
                          {dept?.nome ?? '—'}{func?.nome ? ` • ${func.nome}` : ''}
                        </td>
                        <td>
                          <span className={t.prioridade === 'alta' ? 'inline-status inline-status-danger' : t.prioridade === 'media' ? 'inline-status inline-status-warning' : 'inline-status'}>
                            {t.prioridade}
                          </span>
                        </td>
                        <td className="text-sm-muted">
                          {t.prazo ? new Date(`${t.prazo}T00:00:00`).toLocaleDateString('pt-BR') : '—'}
                        </td>
                        <td>
                          <span className={t.status === 'concluida' ? 'inline-status inline-status-success' : t.status === 'cancelada' ? 'inline-status inline-status-danger' : 'inline-status inline-status-warning'}>
                            {t.status}
                          </span>
                        </td>
                        <td>
                          <div className="module-grid align-start">
                            {t.status !== 'concluida' && (
                              <form action={handleStatus}>
                                <input type="hidden" name="tarefa_id" value={t.id} />
                                <input type="hidden" name="status" value="concluida" />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-primary">Concluir</button>
                              </form>
                            )}
                            {t.status !== 'cancelada' && t.status !== 'concluida' && (
                              <form action={handleStatus}>
                                <input type="hidden" name="tarefa_id" value={t.id} />
                                <input type="hidden" name="status" value="cancelada" />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-secondary">Cancelar</button>
                              </form>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
