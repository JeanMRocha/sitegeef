import Link from 'next/link';
import {
  deactivateBibliotecaAcquisitionBudget,
  getBibliotecaAcquisitionBudgets,
  getCentrosCusto,
  saveBibliotecaAcquisitionBudget,
} from '../actions';

export const metadata = { title: 'Orçamentos de aquisições da Biblioteca' };

type AcquisitionBudget = {
  id: string;
  nome: string;
  periodo_inicio: string;
  periodo_fim: string;
  limite: number | string;
  centro_custo_id: string | null;
  centro_custo: string | null;
  ativo: boolean;
  valor_utilizado: number | string;
  valor_pago: number | string;
  valor_reservado: number | string;
  saldo_disponivel: number | string;
};

const currency = (value: number | string) => new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL',
}).format(Number(value));

function dateLabel(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR');
}

export default async function BibliotecaAcquisitionBudgetsPage() {
  const [rawBudgets, centers] = await Promise.all([
    getBibliotecaAcquisitionBudgets(),
    getCentrosCusto(true),
  ]);
  const budgets = rawBudgets as AcquisitionBudget[];

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Financeiro · Biblioteca</span>
          <h1 className="admin-page-title">Orçamentos de aquisições</h1>
          <p className="admin-page-subtitle">Defina períodos e limites aprovados pela instituição. Sem orçamento ativo aplicável, a aprovação segue sem empenho orçamentário.</p>
        </div>
        <div className="module-grid align-start">
          <Link href="/admin/financeiro/aquisicoes-biblioteca" className="admin-btn admin-btn-secondary">Pagamentos de aquisições</Link>
          <Link href="/admin/financeiro/configuracoes/biblioteca" className="admin-btn admin-btn-secondary">Integração Biblioteca</Link>
        </div>
      </div>

      <section className="area-section">
        <h2>Novo orçamento</h2>
        <p className="text-sm-muted">O centro de custo deve corresponder ao centro configurado para os pagamentos das aquisições. Não são criados valores padrão nem períodos automaticamente.</p>
        <form action={saveBibliotecaAcquisitionBudget} className="admin-card admin-form module-grid align-start">
          <label className="profile-form-field"><span>Nome</span><input className="profile-form-input" name="nome" required minLength={2} maxLength={120} /></label>
          <label className="profile-form-field"><span>Início</span><input className="profile-form-input" type="date" name="periodo_inicio" required /></label>
          <label className="profile-form-field"><span>Fim</span><input className="profile-form-input" type="date" name="periodo_fim" required /></label>
          <label className="profile-form-field"><span>Limite (R$)</span><input className="profile-form-input" type="number" name="limite" min="0.01" max="9999999999.99" step="0.01" required /></label>
          <label className="profile-form-field"><span>Centro de custo</span><select className="profile-form-input" name="centro_custo_id" defaultValue=""><option value="">Sem centro de custo</option>{centers.map((center: any) => <option key={center.id} value={center.id}>{center.nome}</option>)}</select></label>
          <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-primary">Criar orçamento</button></div>
        </form>
      </section>

      {!budgets.length ? <section className="area-section"><div className="area-empty"><p>Nenhum orçamento foi configurado. As aquisições não comprometem limite financeiro até o Financeiro cadastrar um orçamento.</p></div></section> : budgets.map((budget) => {
        const used = Number(budget.valor_utilizado);
        const paid = Number(budget.valor_pago);
        const reserved = Number(budget.valor_reservado);
        return <section className="area-section" key={budget.id}>
          <div className="admin-card">
            <div className="atendimento-section-header">
              <div><span className="inline-status">{budget.ativo ? 'Ativo' : 'Inativo'}</span><h2>{budget.nome}</h2><p className="text-sm-muted">{dateLabel(budget.periodo_inicio)} a {dateLabel(budget.periodo_fim)} · {budget.centro_custo ?? 'Sem centro de custo'}</p></div>
            </div>
            <div className="stat-grid">
              <div className="stat-card"><span>Limite</span><strong>{currency(budget.limite)}</strong></div>
              <div className="stat-card"><span>Utilizado</span><strong>{currency(used)}</strong></div>
              <div className="stat-card"><span>Pago</span><strong>{currency(paid)}</strong></div>
              <div className="stat-card"><span>Reservado</span><strong>{currency(reserved)}</strong></div>
              <div className="stat-card"><span>Disponível</span><strong>{currency(budget.saldo_disponivel)}</strong></div>
            </div>
            <form action={saveBibliotecaAcquisitionBudget} className="admin-form module-grid align-start">
              <input type="hidden" name="orcamento_id" value={budget.id} />
              <label className="profile-form-field"><span>Nome</span><input className="profile-form-input" name="nome" required minLength={2} maxLength={120} defaultValue={budget.nome} /></label>
              <label className="profile-form-field"><span>Início</span><input className="profile-form-input" type="date" name="periodo_inicio" required defaultValue={budget.periodo_inicio} /></label>
              <label className="profile-form-field"><span>Fim</span><input className="profile-form-input" type="date" name="periodo_fim" required defaultValue={budget.periodo_fim} /></label>
              <label className="profile-form-field"><span>Limite (R$)</span><input className="profile-form-input" type="number" name="limite" min="0.01" max="9999999999.99" step="0.01" required defaultValue={Number(budget.limite).toFixed(2)} /></label>
              <label className="profile-form-field"><span>Centro de custo</span><select className="profile-form-input" name="centro_custo_id" defaultValue={budget.centro_custo_id ?? ''}><option value="">Sem centro de custo</option>{centers.map((center: any) => <option key={center.id} value={center.id}>{center.nome}</option>)}</select></label>
              <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-secondary">Salvar orçamento</button></div>
            </form>
            {budget.ativo && <form action={deactivateBibliotecaAcquisitionBudget} className="form-actions-row"><input type="hidden" name="orcamento_id" value={budget.id} /><button type="submit" className="admin-btn admin-btn-secondary">Desativar orçamento</button></form>}
          </div>
        </section>;
      })}
    </div>
  );
}
