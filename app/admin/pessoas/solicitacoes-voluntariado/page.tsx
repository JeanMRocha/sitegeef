import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import {
  atribuirPapelTarefeiroDireto,
  configurarRegrasTarefeiro,
  getPainelSindicanciaData,
  tramitarCandidatura,
} from './actions';

export const metadata = {
  title: 'Sindicância e Aprovação de Tarefeiros - Diretoria GEEF',
};

async function handleSaveRules(formData: FormData) {
  'use server';
  const result = await configurarRegrasTarefeiro({
    meses_minimos_frequentador: Number.parseInt(String(formData.get('meses_minimos_frequentador') ?? '0'), 10) || 0,
    estudos_minimos_periodo: Number.parseInt(String(formData.get('estudos_minimos_periodo') ?? '0'), 10) || 0,
    periodo_estudos_meses: Number.parseInt(String(formData.get('periodo_estudos_meses') ?? '6'), 10) || 6,
    prazo_sindicancia_dias: Number.parseInt(String(formData.get('prazo_sindicancia_dias') ?? '60'), 10) || 60,
    dia_estudo_referencia: String(formData.get('dia_estudo_referencia') ?? 'Terça-feira').trim(),
    resumo_estatuto: String(formData.get('resumo_estatuto') ?? '').trim(),
  });
  redirect(
    buildFlashNoticeUrl('/admin/pessoas/solicitacoes-voluntariado', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleTramitar(formData: FormData) {
  'use server';
  const result = await tramitarCandidatura({
    candidatura_id: String(formData.get('candidatura_id') ?? ''),
    novo_status: String(formData.get('novo_status') ?? '') as
      | 'em_sindicancia'
      | 'em_reuniao_diretoria'
      | 'aprovada'
      | 'negada',
    motivo: String(formData.get('motivo') ?? '').trim() || undefined,
    regras_referencia: String(formData.get('regras_referencia') ?? '').trim() || undefined,
  });
  redirect(
    buildFlashNoticeUrl('/admin/pessoas/solicitacoes-voluntariado', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleAssignDirect(formData: FormData) {
  'use server';
  const result = await atribuirPapelTarefeiroDireto(String(formData.get('pessoa_id') ?? '').trim());
  redirect(
    buildFlashNoticeUrl('/admin/pessoas/solicitacoes-voluntariado', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

export default async function SolicitacoesVoluntariadoPage() {
  const { regras, candidaturas, pessoas } = await getPainelSindicanciaData();

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Presidência / Diretoria • Fluxo Auditável</span>
          <h1 className="admin-page-title">Sindicância e Aprovação de Tarefeiros</h1>
          <p className="admin-page-subtitle">
            Decisões baseadas nos critérios objetivos publicados em{' '}
            <Link href="/estatuto-e-regras">/estatuto-e-regras</Link>, com prazo de {regras?.prazo_sindicancia_dias ?? 60} dias e bilhete obrigatório em caso de negativa.
          </p>
        </div>
      </div>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <h2 className="form-card-title">Critérios Objetivos de Ingresso (Estatuto / Regimento)</h2>
          <form action={handleSaveRules}>
            <div className="form-grid-2">
              <div className="admin-form-group">
                <label htmlFor="meses_minimos_frequentador">Meses mínimos como frequentador</label>
                <input id="meses_minimos_frequentador" name="meses_minimos_frequentador" type="number" min={0} defaultValue={regras?.meses_minimos_frequentador ?? 0} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="estudos_minimos_periodo">Presenças mínimas nos estudos</label>
                <input id="estudos_minimos_periodo" name="estudos_minimos_periodo" type="number" min={0} defaultValue={regras?.estudos_minimos_periodo ?? 0} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="periodo_estudos_meses">Janela de apuração (meses)</label>
                <input id="periodo_estudos_meses" name="periodo_estudos_meses" type="number" min={1} max={60} defaultValue={regras?.periodo_estudos_meses ?? 6} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="prazo_sindicancia_dias">Prazo de sindicância e reunião (dias)</label>
                <input id="prazo_sindicancia_dias" name="prazo_sindicancia_dias" type="number" min={1} max={180} defaultValue={regras?.prazo_sindicancia_dias ?? 60} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="dia_estudo_referencia">Dia de estudo de referência</label>
                <input id="dia_estudo_referencia" name="dia_estudo_referencia" type="text" defaultValue={regras?.dia_estudo_referencia ?? 'Terça-feira'} className="profile-form-input" />
              </div>
            </div>
            <div className="admin-form-group">
              <label htmlFor="resumo_estatuto">Resumo público do Estatuto e princípios</label>
              <textarea id="resumo_estatuto" name="resumo_estatuto" rows={2} defaultValue={regras?.resumo_estatuto ?? ''} className="profile-form-input" />
            </div>
            <div className="form-actions-row">
              <button type="submit" className="admin-btn admin-btn-primary">Salvar e publicar regras</button>
            </div>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <div className="atendimento-section-header">
            <h2>Candidaturas em Sindicância / Reunião de Diretoria</h2>
            <span className="text-sm-muted">{candidaturas.length} registro(s)</span>
          </div>

          {candidaturas.length === 0 ? (
            <div className="area-empty"><p>Nenhuma candidatura enviada pela Minha Área ainda.</p></div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Candidato</th>
                    <th>Apuração objetiva</th>
                    <th>Prazo</th>
                    <th>Status</th>
                    <th>Tramitação / Decisão</th>
                  </tr>
                </thead>
                <tbody>
                  {candidaturas.map((c) => {
                    const person = Array.isArray(c.pessoas) ? c.pessoas[0] : c.pessoas;
                    const dept = Array.isArray(c.departamentos) ? c.departamentos[0] : c.departamentos;
                    const finalized = c.status === 'aprovada' || c.status === 'negada';
                    return (
                      <tr key={c.id}>
                        <td>
                          <strong>{person?.nome ?? '—'}</strong>
                          <div className="text-sm-muted">{person?.email ?? '—'}</div>
                          <div className="text-sm-muted">
                            {dept?.nome ? `Dept.: ${dept.nome}` : 'Sem departamento fixo'}
                            {c.usa_rotina_especial ? ' · Rotina especial' : ''}
                          </div>
                        </td>
                        <td className="text-sm-muted">
                          {c.meses_frequentador_apurado ?? 0} mês(es) · {c.presencas_estudo_apuradas ?? 0} estudo(s)
                          <div>
                            <span className={c.criterios_atendidos ? 'inline-status inline-status-success' : 'inline-status inline-status-warning'}>
                              {c.criterios_atendidos ? 'Critérios atendidos' : 'Abaixo do mínimo'}
                            </span>
                          </div>
                        </td>
                        <td className="text-sm-muted">
                          {c.prazo_analise_em ? new Date(c.prazo_analise_em).toLocaleDateString('pt-BR') : '—'}
                        </td>
                        <td>
                          <span className={c.status === 'aprovada' ? 'inline-status inline-status-success' : c.status === 'negada' ? 'inline-status inline-status-danger' : 'inline-status inline-status-warning'}>
                            {c.status}
                          </span>
                        </td>
                        <td>
                          {finalized ? (
                            <div className="text-sm-muted">
                              {c.decisao_motivo || 'Decisão registrada.'}
                            </div>
                          ) : (
                            <div className="module-grid align-start">
                              {c.status === 'enviada' && (
                                <form action={handleTramitar}>
                                  <input type="hidden" name="candidatura_id" value={c.id} />
                                  <input type="hidden" name="novo_status" value="em_sindicancia" />
                                  <button type="submit" className="admin-btn admin-btn-small admin-btn-secondary">Abrir Sindicância</button>
                                </form>
                              )}
                              {c.status !== 'em_reuniao_diretoria' && (
                                <form action={handleTramitar}>
                                  <input type="hidden" name="candidatura_id" value={c.id} />
                                  <input type="hidden" name="novo_status" value="em_reuniao_diretoria" />
                                  <button type="submit" className="admin-btn admin-btn-small admin-btn-secondary">Pautar Diretoria</button>
                                </form>
                              )}
                              <form action={handleTramitar}>
                                <input type="hidden" name="candidatura_id" value={c.id} />
                                <input type="hidden" name="novo_status" value="aprovada" />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-primary">Aprovar Tarefeiro</button>
                              </form>
                              <form action={handleTramitar} className="module-grid align-start">
                                <input type="hidden" name="candidatura_id" value={c.id} />
                                <input type="hidden" name="novo_status" value="negada" />
                                <input type="text" name="motivo" required placeholder="Motivo do bilhete" className="profile-form-input" />
                                <input type="text" name="regras_referencia" placeholder="Regra / artigo" className="profile-form-input" />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-secondary">Negar</button>
                              </form>
                            </div>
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

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <h2 className="form-card-title">Atribuição direta pela Diretoria</h2>
          <form action={handleAssignDirect} className="module-grid align-start">
            <select name="pessoa_id" required defaultValue="" className="profile-form-input">
              <option value="" disabled>— Selecione a pessoa —</option>
              {pessoas.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}{p.email ? ` (${p.email})` : ''}</option>
              ))}
            </select>
            <button type="submit" className="admin-btn admin-btn-primary">Atribuir Tarefeiro</button>
          </form>
        </div>
      </section>
    </div>
  );
}
