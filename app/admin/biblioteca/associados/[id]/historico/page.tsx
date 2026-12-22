import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBibliotecaHistoricoAssociacao } from '../../../actions';

export const metadata = { title: 'Histórico da associação - Biblioteca GEEF' };

const actionLabels: Record<string, string> = {
  historico_importado: 'Registro existente na ativação da auditoria',
  estado_base: 'Estado de referência na ativação do histórico',
  criada: 'Associação criada',
  status_alterado: 'Estado alterado',
  circulacao_alterada: 'Bloqueio de circulação alterado',
  tipo_alterado: 'Tipo de associação alterado',
  vigencia_alterada: 'Vigência alterada',
  dados_alterados: 'Dados alterados',
};

export default async function HistoricoAssociacaoBibliotecaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const events = await getBibliotecaHistoricoAssociacao(id);
  if (!events.length) notFound();
  const pessoaNome = events[0].pessoa_nome;

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Biblioteca · Associações</span>
          <h1 className="admin-page-title">Histórico da associação</h1>
          <p className="admin-page-subtitle">{pessoaNome}</p>
        </div>
        <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar a associados</Link>
      </div>
      <section className="area-section">
        <div className="table-surface">
          <table className="admin-table">
            <thead><tr><th>Data e hora</th><th>Evento</th><th>Campos</th><th>Operador</th></tr></thead>
            <tbody>{events.map((event: { id: string; acao: string; campos_alterados: string[]; ator_nome: string; ocorrido_em: string }) => (
              <tr key={event.id}>
                <td>{new Date(event.ocorrido_em).toLocaleString('pt-BR')}</td>
                <td>{actionLabels[event.acao] ?? 'Registro auditado'}</td>
                <td>{event.campos_alterados.map((field) => field.replaceAll('_', ' ')).join(', ') || '—'}</td>
                <td>{event.ator_nome}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="text-sm-muted">A trilha guarda quem alterou a associação, quando e quais campos mudaram; não copia observações nem outros dados pessoais para o log.</p>
        </div>
      </section>
    </div>
  );
}
