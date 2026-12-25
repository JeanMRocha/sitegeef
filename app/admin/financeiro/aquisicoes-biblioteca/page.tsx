import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { getBibliotecaAcquisitionsFinance, getBibliotecaFinanceiroConfig, registerBibliotecaAcquisitionPayment } from '../actions';

export const metadata = { title: 'Pagamentos de aquisições da Biblioteca' };

type AcquisitionPayment = {
  id: string;
  valor: number | string;
  data_pagamento: string;
  forma_pagamento: string;
  referencia: string | null;
  observacao: string | null;
  registrado_em: string;
};

type AcquisitionFinanceRow = {
  pedido_id: string;
  numero: string;
  fornecedor: string;
  status: string;
  valor_aprovado: number | string;
  valor_pago: number | string;
  saldo: number | string;
  pagamentos: AcquisitionPayment[];
};

const currency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
const paymentMethods: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito', cheque: 'Cheque', transferencia: 'Transferência',
};

export default async function BibliotecaAcquisitionFinancePage() {
  const [rawOrders, config] = await Promise.all([getBibliotecaAcquisitionsFinance(), getBibliotecaFinanceiroConfig()]);
  const orders = rawOrders as AcquisitionFinanceRow[];
  const expenseAccountConfigured = Boolean(config?.conta_despesa_aquisicao_id);
  const totalOutstanding = orders.reduce((sum, order) => sum + Math.max(0, Number(order.saldo)), 0);

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div><span className="admin-dashboard-kicker">Financeiro · Biblioteca</span><h1 className="admin-page-title">Pagamentos de aquisições</h1><p className="admin-page-subtitle">Pedidos aprovados, saldo disponível e parcelas registradas no razão financeiro.</p></div>
        <div className="module-grid align-start"><Link href="/admin/financeiro/aquisicoes-biblioteca/relatorio" className="admin-btn admin-btn-secondary">Relatório financeiro</Link><Link href="/admin/financeiro/orcamentos-biblioteca" className="admin-btn admin-btn-secondary">Orçamentos</Link><Link href="/admin/financeiro/configuracoes/biblioteca" className="admin-btn admin-btn-secondary">Configurar classificação</Link><Link href="/admin/biblioteca/aquisicoes" className="admin-btn admin-btn-secondary">Operação de aquisições</Link></div>
      </div>

      <section className="area-section"><div className="stat-grid"><div className="stat-card"><span>Saldo aprovado disponível</span><strong>{currency(totalOutstanding)}</strong></div><div className="stat-card"><span>Pedidos com valor</span><strong>{orders.length}</strong></div></div></section>

      {!expenseAccountConfigured && <section className="area-section"><div className="admin-card"><h2>Configure a conta de despesa</h2><p>Antes de registrar pagamentos, selecione a conta de despesa da Biblioteca no plano de contas.</p><Link href="/admin/financeiro/configuracoes/biblioteca" className="admin-btn admin-btn-primary">Abrir integração financeira</Link></div></section>}

      {!orders.length ? <section className="area-section"><div className="area-empty"><p>Não há pedidos aprovados com preços completos para pagar.</p></div></section> : orders.map((order) => {
        const paid = Number(order.valor_pago);
        const balance = Math.max(0, Number(order.saldo));
        return <section className="area-section" key={order.pedido_id}>
          <div className="admin-card">
            <div className="atendimento-section-header"><div><h2>{order.numero} · {order.fornecedor}</h2><p className="text-sm-muted">Situação: {order.status} · Aprovado: {currency(Number(order.valor_aprovado))} · Pago: {currency(paid)} · Saldo: {currency(balance)}</p></div></div>
            {balance > 0 && order.status !== 'cancelado' && expenseAccountConfigured && <form action={registerBibliotecaAcquisitionPayment} className="admin-form module-grid align-start">
              <input type="hidden" name="pedido_id" value={order.pedido_id} />
              <input type="hidden" name="chave_idempotencia" value={randomUUID()} />
              <label className="profile-form-field"><span>Valor da parcela (R$)</span><input className="profile-form-input" type="number" name="valor" min="0.01" max={balance.toFixed(2)} step="0.01" defaultValue={balance.toFixed(2)} required /></label>
              <label className="profile-form-field"><span>Data do pagamento</span><input className="profile-form-input" type="date" name="data_pagamento" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
              <label className="profile-form-field"><span>Forma de pagamento</span><select className="profile-form-input" name="forma_pagamento" defaultValue="pix" required>{Object.entries(paymentMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="profile-form-field"><span>Fatura ou referência (opcional)</span><input className="profile-form-input" name="referencia" maxLength={100} /></label>
              <label className="profile-form-field"><span>Observação (opcional)</span><input className="profile-form-input" name="observacao" maxLength={1000} /></label>
              <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-primary">Registrar pagamento e lançar despesa</button></div>
            </form>}
            {balance > 0 && order.status === 'cancelado' && <p className="text-sm-muted">Pedido cancelado; o histórico financeiro permanece visível e não aceita novas parcelas.</p>}
            {order.pagamentos?.length > 0 && <div className="table-surface mt-1"><table className="admin-table"><thead><tr><th>Data</th><th>Valor</th><th>Forma</th><th>Referência</th><th>Observação</th></tr></thead><tbody>{order.pagamentos.map((payment) => <tr key={payment.id}><td>{new Date(`${payment.data_pagamento}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{currency(Number(payment.valor))}</td><td>{paymentMethods[payment.forma_pagamento] ?? payment.forma_pagamento}</td><td>{payment.referencia ?? '—'}</td><td>{payment.observacao ?? '—'}</td></tr>)}</tbody></table></div>}
          </div>
        </section>;
      })}
    </div>
  );
}
