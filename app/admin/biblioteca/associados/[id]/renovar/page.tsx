import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getBibliotecaAssociacoes, getBibliotecaTiposAssociacao, renewBibliotecaAssociacao } from '../../../actions';

export const metadata = { title: 'Renovar associação da Biblioteca - Admin GEEF' };

export default async function RenovarAssociacaoBibliotecaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [associacoes, tipos] = await Promise.all([
    getBibliotecaAssociacoes(),
    getBibliotecaTiposAssociacao(),
  ]);
  const associacao = associacoes.find((item: { id: string }) => item.id === id);
  if (!associacao || associacao.status !== 'ativo') notFound();

  const hoje = new Date().toISOString().slice(0, 10);
  const podeRenovarAgora = associacao.inicio_em < hoje && (!associacao.fim_em || associacao.fim_em < hoje);

  async function handleSubmit(formData: FormData) {
    'use server';
    const result = await renewBibliotecaAssociacao(id, formData);
    redirect(buildFlashNoticeUrl(
      result.success ? '/admin/biblioteca/associados' : `/admin/biblioteca/associados/${id}/renovar`,
      {
        variant: result.success ? 'success' : 'error',
        message: result.success ? 'Nova vigência registrada.' : 'Não foi possível renovar. Confira as datas e o estado da associação.',
      },
    ));
  }

  if (!podeRenovarAgora) {
    return <div className="area-page"><div className="admin-page-header"><div><h1 className="admin-page-title">Renovação ainda não disponível</h1><p className="admin-page-subtitle">A nova vigência só pode começar hoje ou antes, depois do início atual e sem sobreposição.</p></div><Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar a associados</Link></div></div>;
  }

  return <div className="area-page">
    <div className="admin-page-header">
      <div><span className="admin-dashboard-kicker">Biblioteca</span><h1 className="admin-page-title">Nova vigência</h1><p className="admin-page-subtitle">Renovação de {associacao.nome}; o histórico anterior será preservado.</p></div>
      <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar a associados</Link>
    </div>
    <section className="area-section"><div className="table-surface">
      <p><strong>Vigência atual:</strong> {associacao.inicio_em} até {associacao.fim_em || 'sem data final'}.</p>
      <form action={handleSubmit} className="admin-form">
        <label className="profile-form-field"><span>Início da nova vigência</span><input name="inicio_em" type="date" required min={hoje} defaultValue={hoje} className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Fim previsto (opcional)</span><input name="fim_em" type="date" min={hoje} className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Tipo de associação</span><select name="tipo_associacao_id" defaultValue={associacao.tipo_associacao_id && tipos.some((tipo: { id: string }) => tipo.id === associacao.tipo_associacao_id) ? associacao.tipo_associacao_id : ''} className="profile-form-input"><option value="">Sem classificação</option>{tipos.map((tipo: { id: string; nome: string; vigencia_padrao_dias: number | null }) => <option key={tipo.id} value={tipo.id}>{tipo.nome}{tipo.vigencia_padrao_dias ? ` · ${tipo.vigencia_padrao_dias} dias` : ''}</option>)}</select></label>
        <label className="profile-form-field"><span>Observações desta vigência</span><textarea name="observacoes" rows={3} maxLength={2000} className="profile-form-input" /></label>
        <p className="text-sm-muted">A data final informada prevalece. Sem data final, a vigência padrão do tipo é aplicada; sem prazo configurado, a nova vigência não tem fim automático. Renovação não calcula mensalidade.</p>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Registrar nova vigência</button>
      </form>
    </div></section>
  </div>;
}
