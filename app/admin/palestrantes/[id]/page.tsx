import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  getHistoricoPalestrante,
  getPalestranteById,
  getPalestrantesFormData,
  togglePalestranteStatus,
  updatePalestrante,
} from '../actions';
import { PalestranteForm } from '../novo/page';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

export const metadata = { title: 'Editar Palestrante - Admin GEEF' };

async function handleUpdate(id: string, formData: FormData) {
  'use server';
  const result = await updatePalestrante(id, {
    nome: String(formData.get('nome') || ''),
    pessoaId: String(formData.get('pessoa_id') || '') || undefined,
    origemTipo: String(formData.get('origem_tipo') || 'externo') === 'casa' ? 'casa' : 'externo',
    cidade: String(formData.get('cidade') || ''),
    instituicao: String(formData.get('instituicao') || ''),
    contato: String(formData.get('contato') || ''),
    temasPrincipais: String(formData.get('temas_principais') || ''),
    curriculo: String(formData.get('curriculo') || ''),
    observacoes: String(formData.get('observacoes') || ''),
  });
  redirect(buildFlashNoticeUrl(`/admin/palestrantes/${id}`, { variant: result.success ? 'success' : 'error', message: result.success ? 'Palestrante salvo.' : 'Não foi possível salvar.' }));
}

export default async function EditarPalestrantePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [palestrante, { pessoas }, historico] = await Promise.all([
    getPalestranteById(id),
    getPalestrantesFormData(),
    getHistoricoPalestrante(id),
  ]);
  if (!palestrante) return <div className="area-empty">Palestrante não encontrado.</div>;
  const currentPalestrante = palestrante;
  async function handleToggle() {
    'use server';
    const result = await togglePalestranteStatus(id, !currentPalestrante.ativo);
    redirect(buildFlashNoticeUrl(`/admin/palestrantes/${id}`, { variant: result.success ? 'success' : 'error', message: 'Status atualizado.' }));
  }
  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Editar Palestrante</h1>
          <p className="admin-page-subtitle">
            {currentPalestrante.nome} · {currentPalestrante.origem_tipo === 'casa' ? 'Da casa (GEEF)' : 'Externo / Convidado'}
          </p>
        </div>
        <div className="module-grid align-start">
          <Link href="/admin/reuniao-publica/fichas" className="admin-btn admin-btn-secondary">Registrar ficha</Link>
          <form action={handleToggle}><button className="admin-btn admin-btn-secondary">{currentPalestrante.ativo ? 'Ativo' : 'Inativo'}</button></form>
        </div>
      </div>

      <PalestranteForm
        title="Dados e currículo do palestrante"
        pessoas={pessoas}
        values={currentPalestrante}
        action={(formData) => handleUpdate(id, formData)}
      />

      <section className="area-section">
        <div className="admin-card panel-accent-card" style={{ maxWidth: '880px', margin: '1.5rem auto 0' }}>
          <div className="atendimento-section-header">
            <h2>Histórico de Apresentações na Casa</h2>
            <span className="text-sm-muted">{historico.length} registro(s)</span>
          </div>
          {historico.length === 0 ? (
            <div className="area-empty"><p>Nenhuma apresentação registrada nas fichas ainda.</p></div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr><th>Data</th><th>Tipo</th><th>Tema</th><th>Participantes</th><th>Passes</th><th>Vídeo</th></tr>
                </thead>
                <tbody>
                  {historico.map((item) => (
                    <tr key={item.id}>
                      <td className="text-sm-muted">{new Date(`${item.data_reuniao}T00:00:00`).toLocaleDateString('pt-BR')}</td>
                      <td><span className="inline-status">{item.tipo_evento}</span></td>
                      <td><strong>{item.tema}</strong></td>
                      <td>{item.num_participantes}</td>
                      <td>{item.num_passes}</td>
                      <td>
                        {item.youtube_url ? (
                          <a href={item.youtube_url} target="_blank" rel="noreferrer">Ver vídeo</a>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <div style={{ textAlign: 'center', marginTop: '1rem' }}>
        <Link href="/admin/palestrantes">Voltar para palestrantes</Link>
      </div>
    </div>
  );
}
