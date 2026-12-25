import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getFichasReuniaoData, salvarFichaReuniao } from './actions';

export const metadata = {
  title: 'Fichas de Reunião Pública e Eventos - Admin GEEF',
};

async function handleSaveFicha(formData: FormData) {
  'use server';
  const result = await salvarFichaReuniao({
    data_reuniao: String(formData.get('data_reuniao') ?? '').trim(),
    tipo_evento: String(formData.get('tipo_evento') ?? 'reuniao_publica'),
    palestrante_id: String(formData.get('palestrante_id') ?? '').trim() || undefined,
    orador_nome: String(formData.get('orador_nome') ?? '').trim() || undefined,
    orador_origem_tipo: String(formData.get('orador_origem_tipo') ?? 'externo'),
    orador_instituicao: String(formData.get('orador_instituicao') ?? '').trim() || undefined,
    orador_cidade: String(formData.get('orador_cidade') ?? '').trim() || undefined,
    tema: String(formData.get('tema') ?? '').trim(),
    resumo: String(formData.get('resumo') ?? '').trim() || undefined,
    youtube_url: String(formData.get('youtube_url') ?? '').trim() || undefined,
    num_participantes: Number.parseInt(String(formData.get('num_participantes') ?? '0'), 10) || 0,
    num_passes: Number.parseInt(String(formData.get('num_passes') ?? '0'), 10) || 0,
    num_criancas: Number.parseInt(String(formData.get('num_criancas') ?? '0'), 10) || 0,
    recepcao_nome: String(formData.get('recepcao_nome') ?? '').trim() || undefined,
    dirigente_nome: String(formData.get('dirigente_nome') ?? '').trim() || undefined,
    apoio_nome: String(formData.get('apoio_nome') ?? '').trim() || undefined,
    paginista_nome: String(formData.get('paginista_nome') ?? '').trim() || undefined,
    prece_inicial_nome: String(formData.get('prece_inicial_nome') ?? '').trim() || undefined,
    prece_final_nome: String(formData.get('prece_final_nome') ?? '').trim() || undefined,
    observacoes: String(formData.get('observacoes') ?? '').trim() || undefined,
  });

  redirect(
    buildFlashNoticeUrl('/admin/reuniao-publica/fichas', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

export default async function FichasReuniaoPage() {
  const { fichas, palestrantes } = await getFichasReuniaoData();
  const totalReunioes = fichas.length;
  const totalParticipantes = fichas.reduce((sum, item) => sum + Number(item.num_participantes ?? 0), 0);
  const mediaParticipantes = totalReunioes > 0 ? Math.round(totalParticipantes / totalReunioes) : 0;

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Reunião Pública • Memória Histórica</span>
          <h1 className="admin-page-title">Fichas de Reunião e Eventos</h1>
          <p className="admin-page-subtitle">
            Registre participantes, passes, as 6 funções da escala (Recepção, Dirigente, Apoio, Paginista, Prece Inicial e Final), orador, origem e tema.
          </p>
        </div>
        <div className="module-grid align-start">
          <Link href="/admin/palestrantes" className="admin-btn admin-btn-secondary">Palestrantes e Currículos</Link>
          <Link href="/admin/escalas" className="admin-btn admin-btn-secondary">Escalas</Link>
        </div>
      </div>

      <section className="area-section">
        <div className="stat-grid">
          <div className="stat-card">
            <span>Reuniões / eventos registrados</span>
            <strong className="text-primary">{totalReunioes}</strong>
          </div>
          <div className="stat-card">
            <span>Total de participantes</span>
            <strong className="text-success">{totalParticipantes}</strong>
          </div>
          <div className="stat-card">
            <span>Média por reunião</span>
            <strong>{mediaParticipantes}</strong>
          </div>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <h2 className="form-card-title">Registrar Ficha de Reunião / Evento</h2>
          <form action={handleSaveFicha}>
            <div className="form-grid-2">
              <div className="admin-form-group">
                <label htmlFor="data_reuniao">Data *</label>
                <input id="data_reuniao" name="data_reuniao" type="date" required className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="tipo_evento">Tipo</label>
                <select id="tipo_evento" name="tipo_evento" className="profile-form-input" defaultValue="reuniao_publica">
                  <option value="reuniao_publica">Reunião Pública</option>
                  <option value="evento_especial">Evento Especial</option>
                  <option value="estudo_aberto">Estudo Aberto</option>
                  <option value="comemoracao">Comemoração</option>
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="palestrante_id">Palestrante cadastrado (opcional)</label>
                <select id="palestrante_id" name="palestrante_id" className="profile-form-input" defaultValue="">
                  <option value="">— Informar manualmente abaixo —</option>
                  {palestrantes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} ({p.origem_tipo === 'casa' ? 'Da casa' : 'Externo'}
                      {p.cidade ? ` · ${p.cidade}` : ''})
                    </option>
                  ))}
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="orador_nome">Nome do orador (se não selecionado)</label>
                <input id="orador_nome" name="orador_nome" type="text" className="profile-form-input" placeholder="Ex.: Nome do palestrante" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="orador_origem_tipo">Origem do orador</label>
                <select id="orador_origem_tipo" name="orador_origem_tipo" className="profile-form-input" defaultValue="externo">
                  <option value="externo">Externo / Convidado</option>
                  <option value="casa">Da casa (GEEF)</option>
                </select>
              </div>
              <div className="admin-form-group">
                <label htmlFor="orador_instituicao">Casa / Instituição de origem</label>
                <input id="orador_instituicao" name="orador_instituicao" type="text" className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="orador_cidade">Cidade de origem</label>
                <input id="orador_cidade" name="orador_cidade" type="text" className="profile-form-input" placeholder="Ex.: Santa Maria Madalena-RJ" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="tema">Tema da palestra / evento *</label>
                <input id="tema" name="tema" type="text" required minLength={2} className="profile-form-input" />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="admin-form-group">
                <label htmlFor="num_participantes">Nº de participantes</label>
                <input id="num_participantes" name="num_participantes" type="number" min={0} defaultValue={0} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="num_passes">Nº de passes</label>
                <input id="num_passes" name="num_passes" type="number" min={0} defaultValue={0} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="num_criancas">Nº de crianças (Evangelização)</label>
                <input id="num_criancas" name="num_criancas" type="number" min={0} defaultValue={0} className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="youtube_url">Link do vídeo (YouTube, opcional)</label>
                <input id="youtube_url" name="youtube_url" type="url" className="profile-form-input" placeholder="https://www.youtube.com/watch?v=..." />
              </div>
            </div>

            <h3 className="form-card-title" style={{ marginTop: '1rem' }}>Funções da Escala na Reunião</h3>
            <div className="form-grid-2">
              <div className="admin-form-group">
                <label htmlFor="recepcao_nome">Recepção</label>
                <input id="recepcao_nome" name="recepcao_nome" type="text" className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="dirigente_nome">Dirigente</label>
                <input id="dirigente_nome" name="dirigente_nome" type="text" className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="apoio_nome">Apoio</label>
                <input id="apoio_nome" name="apoio_nome" type="text" className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="paginista_nome">Paginista</label>
                <input id="paginista_nome" name="paginista_nome" type="text" className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="prece_inicial_nome">Prece Inicial</label>
                <input id="prece_inicial_nome" name="prece_inicial_nome" type="text" className="profile-form-input" />
              </div>
              <div className="admin-form-group">
                <label htmlFor="prece_final_nome">Prece Final</label>
                <input id="prece_final_nome" name="prece_final_nome" type="text" className="profile-form-input" />
              </div>
            </div>

            <div className="admin-form-group">
              <label htmlFor="resumo">Resumo / Observações históricas</label>
              <textarea id="resumo" name="resumo" rows={2} className="profile-form-input" />
            </div>

            <div className="form-actions-row">
              <button type="submit" className="admin-btn admin-btn-primary">
                Salvar ficha no histórico
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          <div className="atendimento-section-header">
            <h2>Histórico de Reuniões e Eventos</h2>
            <span className="text-sm-muted">{fichas.length} registro(s)</span>
          </div>
          {fichas.length === 0 ? (
            <div className="area-empty"><p>Nenhuma ficha registrada ainda.</p></div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Orador / Origem</th>
                    <th>Tema</th>
                    <th>Part.</th>
                    <th>Recepção</th>
                    <th>Dirigente</th>
                    <th>Apoio</th>
                    <th>Paginista</th>
                    <th>Prece Inic.</th>
                    <th>Prece Final</th>
                  </tr>
                </thead>
                <tbody>
                  {fichas.map((f) => (
                    <tr key={f.id}>
                      <td className="text-sm-muted">{new Date(`${f.data_reuniao}T00:00:00`).toLocaleDateString('pt-BR')}</td>
                      <td>
                        <strong>{f.orador_nome}</strong>
                        <div className="text-sm-muted">
                          {f.orador_origem_tipo === 'casa' ? 'Da casa' : 'Externo'}
                          {f.orador_cidade ? ` · ${f.orador_cidade}` : ''}
                        </div>
                      </td>
                      <td>{f.tema}</td>
                      <td><strong>{f.num_participantes}</strong></td>
                      <td className="text-sm-muted">{f.recepcao_nome || '—'}</td>
                      <td className="text-sm-muted">{f.dirigente_nome || '—'}</td>
                      <td className="text-sm-muted">{f.apoio_nome || '—'}</td>
                      <td className="text-sm-muted">{f.paginista_nome || '—'}</td>
                      <td className="text-sm-muted">{f.prece_inicial_nome || '—'}</td>
                      <td className="text-sm-muted">{f.prece_final_nome || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
