import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import {
  aprovarSolicitacaoVoluntariado,
  atribuirPapelTarefeiroDireto,
  getSolicitacoesVoluntariadoData,
  recusarSolicitacaoVoluntariado,
} from './actions';

export const metadata = {
  title: 'Solicitações de Voluntariado - Presidência / Diretoria GEEF',
};

async function handleApprove(formData: FormData) {
  'use server';
  const id = String(formData.get('solicitacao_id') ?? '');
  const obs = String(formData.get('observacao') ?? '').trim() || undefined;
  const result = await aprovarSolicitacaoVoluntariado(id, obs);
  redirect(
    buildFlashNoticeUrl('/admin/pessoas/solicitacoes-voluntariado', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleReject(formData: FormData) {
  'use server';
  const id = String(formData.get('solicitacao_id') ?? '');
  const obs = String(formData.get('observacao') ?? '').trim() || undefined;
  const result = await recusarSolicitacaoVoluntariado(id, obs);
  redirect(
    buildFlashNoticeUrl('/admin/pessoas/solicitacoes-voluntariado', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleAssignDirect(formData: FormData) {
  'use server';
  const pessoaId = String(formData.get('pessoa_id') ?? '').trim();
  const result = await atribuirPapelTarefeiroDireto(pessoaId);
  redirect(
    buildFlashNoticeUrl('/admin/pessoas/solicitacoes-voluntariado', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

export default async function SolicitacoesVoluntariadoPage() {
  const { solicitacoes, pessoas } = await getSolicitacoesVoluntariadoData();

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Presidência / Diretoria</span>
          <h1 className="admin-page-title">Aprovação de Tarefeiros</h1>
          <p className="admin-page-subtitle">
            Nenhuma pessoa se torna tarefeiro por conta própria. Analise as manifestações enviadas pelo site ou atribua o papel diretamente a uma pessoa cadastrada.
          </p>
        </div>
      </div>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <h2 className="form-card-title">Atribuir papel de Tarefeiro a pessoa já cadastrada</h2>
          <form action={handleAssignDirect} className="module-grid align-start">
            <select name="pessoa_id" required defaultValue="" className="profile-form-input">
              <option value="" disabled>— Selecione a pessoa —</option>
              {pessoas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}{p.email ? ` (${p.email})` : ''}
                </option>
              ))}
            </select>
            <button type="submit" className="admin-btn admin-btn-primary">
              Atribuir Tarefeiro
            </button>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <div className="atendimento-section-header">
            <h2>Manifestações de Interesse</h2>
            <span className="text-sm-muted">{solicitacoes.length} registro(s)</span>
          </div>

          {solicitacoes.length === 0 ? (
            <div className="area-empty">
              <p>Nenhuma manifestação de voluntariado recebida ainda.</p>
            </div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Nome / E-mail</th>
                    <th>Departamento</th>
                    <th>Disponibilidade</th>
                    <th>Status</th>
                    <th>Decisão</th>
                  </tr>
                </thead>
                <tbody>
                  {solicitacoes.map((sol) => {
                    const dept = Array.isArray(sol.departamentos) ? sol.departamentos[0] : sol.departamentos;
                    return (
                      <tr key={sol.id}>
                        <td className="text-sm-muted">
                          {new Date(sol.criado_em).toLocaleDateString('pt-BR')}
                        </td>
                        <td>
                          <strong>{sol.nome}</strong>
                          <div className="text-sm-muted">{sol.email}</div>
                        </td>
                        <td className="text-sm-muted">{dept?.nome ?? '—'}</td>
                        <td className="text-sm-muted">{sol.disponibilidade ?? '—'}</td>
                        <td>
                          <span
                            className={
                              sol.status === 'aprovada'
                                ? 'inline-status inline-status-success'
                                : sol.status === 'recusada'
                                  ? 'inline-status inline-status-danger'
                                  : 'inline-status inline-status-warning'
                            }
                          >
                            {sol.status}
                          </span>
                        </td>
                        <td>
                          {sol.status === 'pendente' ? (
                            <div className="module-grid align-start">
                              <form action={handleApprove}>
                                <input type="hidden" name="solicitacao_id" value={sol.id} />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-primary">
                                  Aprovar como Tarefeiro
                                </button>
                              </form>
                              <form action={handleReject}>
                                <input type="hidden" name="solicitacao_id" value={sol.id} />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-secondary">
                                  Recusar
                                </button>
                              </form>
                            </div>
                          ) : (
                            <span className="text-sm-muted">
                              {sol.analisado_em
                                ? `Analisada em ${new Date(sol.analisado_em).toLocaleDateString('pt-BR')}`
                                : sol.status}
                            </span>
                          )}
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
