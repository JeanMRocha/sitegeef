import Link from 'next/link';
import { getBibliotecaAcquisitionsFinance } from '../../actions';
import {
  buildBibliotecaAcquisitionFinanceReport,
  validateBibliotecaAcquisitionFinancePeriod,
  type BibliotecaAcquisitionFinanceOrder,
} from '@/lib/financeiro/biblioteca-acquisition-report';

export const metadata = { title: 'Relatório financeiro de aquisições da Biblioteca' };

const currency = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const methods: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito', cheque: 'Cheque', transferencia: 'Transferência',
};

export default async function BibliotecaAcquisitionFinanceReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  let periodError = false;
  try {
    validateBibliotecaAcquisitionFinancePeriod(params);
  } catch {
    periodError = true;
  }
  const rawOrders = periodError ? [] : await getBibliotecaAcquisitionsFinance();
  const report = buildBibliotecaAcquisitionFinanceReport(
    rawOrders as BibliotecaAcquisitionFinanceOrder[],
    periodError ? {} : params,
  );
  const query = new URLSearchParams();
  if (report.from) query.set('from', report.from);
  if (report.to) query.set('to', report.to);
  const periodQuery = query.toString();

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Financeiro · Biblioteca</span>
          <h1 className="admin-page-title">Relatório financeiro de aquisições</h1>
          <p className="admin-page-subtitle">Pagamentos conciliados por mês e forma de pagamento. Acesso restrito ao Financeiro.</p>
        </div>
        <div className="module-grid align-start">
          <Link href="/admin/financeiro/aquisicoes-biblioteca" className="admin-btn admin-btn-secondary">Pagamentos de aquisições</Link>
          {!periodError && <Link href={`/api/admin/financeiro/aquisicoes-biblioteca/relatorio${periodQuery ? `?${periodQuery}` : ''}`} className="admin-btn admin-btn-secondary">Exportar CSV</Link>}
        </div>
      </div>

      <section className="admin-card">
        {periodError && <p role="alert" className="text-sm-muted">O período informado não é válido. Corrija as datas para carregar ou exportar o relatório.</p>}
        <form method="get" className="module-grid align-start" aria-label="Filtrar período dos pagamentos">
          <label className="profile-form-field"><span>Data inicial do pagamento</span><input className="profile-form-input" type="date" name="from" defaultValue={periodError ? params.from ?? '' : report.from ?? ''} /></label>
          <label className="profile-form-field"><span>Data final do pagamento</span><input className="profile-form-input" type="date" name="to" defaultValue={periodError ? params.to ?? '' : report.to ?? ''} /></label>
          <div className="form-actions-row"><button className="admin-btn admin-btn-primary" type="submit">Aplicar período</button><Link className="admin-btn admin-btn-secondary" href="/admin/financeiro/aquisicoes-biblioteca/relatorio">Limpar</Link></div>
        </form>
      </section>

      <section className="area-section">
        <div className="stat-grid">
          <div className="stat-card"><span>Pago no período</span><strong>{currency(report.paidAmountCents)}</strong></div>
          <div className="stat-card"><span>Parcelas no período</span><strong>{report.paidPaymentCount}</strong></div>
          <div className="stat-card"><span>Pedidos pagos no período</span><strong>{report.paidOrderCount}</strong></div>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card">
          <h2>Posição atual dos pedidos</h2>
          <div className="stat-grid">
            <div className="stat-card"><span>Valor aprovado</span><strong>{currency(report.approvedAmountCents)}</strong></div>
            <div className="stat-card"><span>Saldo em aberto</span><strong>{currency(report.outstandingAmountCents)}</strong></div>
          </div>
          <p className="text-sm-muted">A posição aprovada e o saldo em aberto consideram todos os pedidos não cancelados, sem filtro de data. O período acima filtra somente parcelas pela data efetiva do pagamento; parcelas históricas de pedidos cancelados continuam no total pago do período.</p>
        </div>
      </section>

      <section className="area-section">
        <h2>Pagamentos por mês e forma</h2>
        {report.monthly.length === 0 ? <div className="area-empty"><p>Nenhum pagamento corresponde ao período informado.</p></div> : <div className="table-surface"><table className="admin-table"><thead><tr><th>Mês</th><th>Forma</th><th>Parcelas</th><th>Pedidos</th><th>Total pago</th></tr></thead><tbody>{report.monthly.map((row) => <tr key={`${row.month}:${row.method}`}><td>{new Date(`${row.month}-01T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</td><td>{methods[row.method] ?? row.method}</td><td>{row.payments}</td><td>{row.orders}</td><td>{currency(row.amountCents)}</td></tr>)}</tbody></table></div>}
        <p className="text-sm-muted">O relatório usa parcelas registradas no subledger da Biblioteca, conciliadas com o razão pela RPC transacional. Valores em moeda são apresentados somente neste módulo Financeiro.</p>
      </section>
    </div>
  );
}
