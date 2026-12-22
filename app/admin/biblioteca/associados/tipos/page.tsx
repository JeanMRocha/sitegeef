import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import {
  createBibliotecaTipoAssociacao,
  getBibliotecaPoliticasReservaAssociacao,
  getBibliotecaTiposAssociacao,
  setBibliotecaPoliticaReservaAssociacao,
  setBibliotecaTipoAssociacaoActive,
  setBibliotecaTipoAssociacaoVigencia,
} from '../../actions';

export const metadata = { title: 'Tipos de associação da Biblioteca - Admin GEEF' };

export default async function TiposAssociacaoBibliotecaPage() {
  const [tipos, politicasReserva] = await Promise.all([
    getBibliotecaTiposAssociacao(true),
    getBibliotecaPoliticasReservaAssociacao(),
  ]);
  const politicasPorTipo = new Map((politicasReserva as Array<{ tipo_associacao_id: string; permite_reservas: boolean; limite_reservas_ativas: number }>).map((policy) => [policy.tipo_associacao_id, policy]));

  async function create(formData: FormData) {
    'use server';
    const result = await createBibliotecaTipoAssociacao(formData);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/associados/tipos', {
      variant: result.success ? 'success' : 'error',
      message: result.success ? 'Tipo de associação salvo.' : 'Não foi possível salvar o tipo de associação.',
    }));
  }

  async function toggle(id: string, active: boolean) {
    'use server';
    await setBibliotecaTipoAssociacaoActive(id, active);
    redirect('/admin/biblioteca/associados/tipos');
  }

  async function saveValidity(id: string, formData: FormData) {
    'use server';
    const result = await setBibliotecaTipoAssociacaoVigencia(id, formData);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/associados/tipos', {
      variant: result.success ? 'success' : 'error',
      message: result.success ? 'Vigência padrão atualizada.' : 'Informe uma vigência entre 1 e 3650 dias ou deixe em branco.',
    }));
  }

  async function saveReservationPolicy(id: string, formData: FormData) {
    'use server';
    const result = await setBibliotecaPoliticaReservaAssociacao(id, formData);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/associados/tipos', {
      variant: result.success ? 'success' : 'error',
      message: result.success ? 'Política de reserva atualizada.' : 'Não foi possível salvar a política de reserva.',
    }));
  }

  return <div className="area-page">
    <div className="admin-page-header">
      <div><span className="admin-dashboard-kicker">Biblioteca</span><h1 className="admin-page-title">Tipos de associação</h1><p className="admin-page-subtitle">Classificações locais da Biblioteca; não alteram vínculos institucionais do GEEF.</p></div>
      <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar a associados</Link>
    </div>
    <section className="area-section">
      <h2>Novo tipo</h2>
      <form action={create} className="admin-form module-grid align-start">
        <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={120} className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Descrição opcional</span><input name="descricao" maxLength={500} className="profile-form-input" /></label>
        <label className="profile-form-field"><span>Vigência padrão (dias; opcional)</span><input name="vigencia_padrao_dias" type="number" min="1" max="3650" className="profile-form-input" /></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar tipo</button>
      </form>
    </section>
    <section className="area-section">
      <div className="table-surface"><table className="admin-table">
        <thead><tr><th>Nome</th><th>Descrição</th><th>Vigência padrão</th><th>Reservas</th><th>Estado</th><th>Ação</th></tr></thead>
        <tbody>{tipos.map((tipo: { id: string; nome: string; descricao: string | null; ativo: boolean; vigencia_padrao_dias: number | null }) => <tr key={tipo.id}>
          <td><strong>{tipo.nome}</strong></td><td>{tipo.descricao || '—'}</td>
          <td><form action={saveValidity.bind(null, tipo.id)} className="module-grid align-start"><input name="vigencia_padrao_dias" type="number" min="1" max="3650" defaultValue={tipo.vigencia_padrao_dias ?? ''} className="profile-form-input" aria-label={`Vigência padrão de ${tipo.nome} em dias`} /><button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar dias</button></form></td>
          <td>{(() => { const policy = politicasPorTipo.get(tipo.id) ?? { permite_reservas: true, limite_reservas_ativas: 0 }; return <form action={saveReservationPolicy.bind(null, tipo.id)} className="module-grid align-start"><label className="profile-form-field"><span>Permitir reservas</span><input name="permite_reservas" type="checkbox" defaultChecked={policy.permite_reservas} /></label><label className="profile-form-field"><span>Limite ativo (0 = sem limite)</span><input name="limite_reservas_ativas" type="number" min="0" max="100" defaultValue={policy.limite_reservas_ativas} className="profile-form-input" /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar</button></form>; })()}</td>
          <td>{tipo.ativo ? 'Ativo' : 'Inativo'}</td>
          <td><form action={toggle.bind(null, tipo.id, !tipo.ativo)}><button type="submit" className="profile-form-btn profile-form-btn-secondary">{tipo.ativo ? 'Desativar' : 'Reativar'}</button></form></td>
        </tr>)}
        {!tipos.length && <tr><td colSpan={6}>Nenhum tipo configurado.</td></tr>}</tbody>
      </table></div>
      <p className="text-sm-muted">A vigência padrão é aplicada quando uma associação nova ou renovada não informa data final. Um fim informado manualmente prevalece. Alterar o padrão não modifica associações já registradas. Desativar um tipo preserva classificações históricas.</p>
      <p className="text-sm-muted">A política de reservas se aplica às pessoas com associação vigente daquele tipo. Limite zero não impõe teto; sem associação vigente, permanece o padrão da Biblioteca de permitir reservas sem limite.</p>
    </section>
  </div>;
}
