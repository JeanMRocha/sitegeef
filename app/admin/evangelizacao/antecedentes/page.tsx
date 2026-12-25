import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getAntecedentesData, registrarAntecedente } from './actions';

export const metadata = {
  title: 'Antecedentes Criminais - Evangelização GEEF',
};

async function handleRegister(formData: FormData) {
  'use server';
  const result = await registrarAntecedente({
    pessoa_id: String(formData.get('pessoa_id') ?? '').trim(),
    orgao_emissor: String(formData.get('orgao_emissor') ?? '').trim(),
    data_emissao: String(formData.get('data_emissao') ?? '').trim(),
    data_validade: String(formData.get('data_validade') ?? '').trim(),
    status: String(formData.get('status') ?? 'valido'),
    protocolo: String(formData.get('protocolo') ?? '').trim() || undefined,
    observacao_restrita: String(formData.get('observacao_restrita') ?? '').trim() || undefined,
  });
  redirect(
    buildFlashNoticeUrl('/admin/evangelizacao/antecedentes', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

const statusClass: Record<string, string> = {
  valido: 'inline-status inline-status-success',
  a_vencer: 'inline-status inline-status-warning',
  em_revisao: 'inline-status inline-status-warning',
  vencido: 'inline-status inline-status-danger',
  rejeitado: 'inline-status inline-status-danger',
};

export default async function AntecedentesEvangelizacaoPage() {
  const { registros, pessoas } = await getAntecedentesData();

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Evangelização Infantil • Acesso Restrito LGPD</span>
          <h1 className="admin-page-title">Histórico de Antecedentes Criminais</h1>
          <p className="admin-page-subtitle">
            Registro auditável e imutável por professora/evangelizadora. Renovações criam novos registros sem apagar o histórico anterior.
          </p>
        </div>
      </div>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <h2 className="form-card-title">Registrar nova verificação / certidão</h2>
          <form action={handleRegister}>
            <div className="form-grid-2">
              <div className="admin-form-group">
                <label htmlFor="pessoa_id">Professora / Evangelizadora *</label>
                <select id="pessoa_id" name="pessoa_id" required className="profile-form-input" defaultValue="">
                  <option value="" disabled>— Selecione —</option>
                  {pessoas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}{p.email ? ` (${p.email})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="orgao_emissor">Órgão emissor *</label>
                <input id="orgao_emissor" name="orgao_emissor" type="text" required className="profile-form-input" placeholder="Ex.: Polícia Federal / Polícia Civil RJ" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="data_emissao">Data de emissão *</label>
                <input id="data_emissao" name="data_emissao" type="date" required className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="data_validade">Validade *</label>
                <input id="data_validade" name="data_validade" type="date" required className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="status">Status</label>
                <select id="status" name="status" className="profile-form-input" defaultValue="valido">
                  <option value="valido">Válido</option>
                  <option value="em_revisao">Em revisão</option>
                  <option value="rejeitado">Rejeitado</option>
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="protocolo">Protocolo / Nº Certidão (opcional)</label>
                <input id="protocolo" name="protocolo" type="text" className="profile-form-input" placeholder="Ex.: 000123/2026" />
              </div>
            </div>
            <div className="admin-form-group">
              <label htmlFor="observacao_restrita">Observação restrita (uso exclusivo da Diretoria)</label>
              <textarea id="observacao_restrita" name="observacao_restrita" rows={2} className="profile-form-input" />
            </div>
            <div className="form-actions-row">
              <button type="submit" className="admin-btn admin-btn-primary">
                Registrar no histórico
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <div className="atendimento-section-header">
            <h2>Histórico registrado</h2>
            <span className="text-sm-muted">{registros.length} registro(s)</span>
          </div>
          {registros.length === 0 ? (
            <div className="area-empty"><p>Nenhum registro de antecedentes cadastrado.</p></div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Professora</th>
                    <th>Órgão / Protocolo</th>
                    <th>Emissão</th>
                    <th>Validade</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {registros.map((row) => {
                    const person = Array.isArray(row.pessoas) ? row.pessoas[0] : row.pessoas;
                    return (
                      <tr key={row.id}>
                        <td><strong>{person?.nome ?? '—'}</strong></td>
                        <td>
                          {row.orgao_emissor}
                          {row.protocolo && <div className="text-sm-muted">Protocolo: {row.protocolo}</div>}
                        </td>
                        <td className="text-sm-muted">
                          {new Date(`${row.data_emissao}T00:00:00`).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="text-sm-muted">
                          {new Date(`${row.data_validade}T00:00:00`).toLocaleDateString('pt-BR')}
                        </td>
                        <td>
                          <span className={statusClass[row.status] ?? 'inline-status'}>
                            {row.status}
                          </span>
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
