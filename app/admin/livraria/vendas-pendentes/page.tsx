import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { resolveStoneProviderMode } from '@/lib/financeiro/banking/provider-factory';
import {
  confirmarPixVendaSandbox,
  gerarPixVendaPendente,
  getVendasPendentes,
  receberVendaPendente,
} from '../actions';

export const metadata = { title: 'Receber vendas pendentes - Livraria GEEF' };

type PixChargeSummary = {
  id: string;
  txid: string;
  copia_e_cola: string;
  status: string;
  expira_em: string;
};

async function receive(formData: FormData) {
  'use server';
  const id = String(formData.get('movimento_id') ?? '');
  const method = String(formData.get('forma_pagamento') ?? '');
  const result = await receberVendaPendente(id, method);
  const destination = buildFlashNoticeUrl('/admin/livraria/vendas-pendentes', result.success
    ? { variant: 'success', message: 'Recebimento registrado no Financeiro.' }
    : { variant: 'error', message: 'Não foi possível registrar o recebimento.' });
  redirect(destination);
}

async function generatePix(formData: FormData) {
  'use server';
  const id = String(formData.get('movimento_id') ?? '');
  const result = await gerarPixVendaPendente(id);
  const destination = buildFlashNoticeUrl('/admin/livraria/vendas-pendentes', {
    variant: result.success ? 'success' : 'error',
    message: result.message,
  });
  redirect(destination);
}

async function simulatePixPayment(formData: FormData) {
  'use server';
  const txid = String(formData.get('txid') ?? '');
  const result = await confirmarPixVendaSandbox(txid);
  const destination = buildFlashNoticeUrl('/admin/livraria/vendas-pendentes', {
    variant: result.success ? 'success' : 'error',
    message: result.message,
  });
  redirect(destination);
}

export default async function VendasPendentesPage() {
  const sales = await getVendasPendentes();
  const isMockMode = resolveStoneProviderMode(process.env.STONE_PROVIDER_MODE) === 'mock';

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Vendas pendentes</h1>
          <p className="admin-page-subtitle">
            Registre o pagamento manual ou gere cobrança Pix Stone integrada ao razão financeiro.
            {isMockMode ? ' (Modo Sandbox/Mock ativo)' : ''}
          </p>
        </div>
      </div>
      <section className="area-section">
        {sales.length === 0 ? <div className="area-empty"><p>Não há vendas pendentes.</p></div> : (
          <div className="table-surface"><table className="admin-table">
            <thead><tr><th>Produto</th><th>Comprador</th><th>Qtd.</th><th>Valor</th><th>Data</th><th>Pix Stone</th><th>Recebimento manual</th></tr></thead>
            <tbody>{sales.map((sale) => {
              const product = Array.isArray(sale.produtos_livraria) ? sale.produtos_livraria[0] : sale.produtos_livraria;
              const person = Array.isArray(sale.pessoas) ? sale.pessoas[0] : sale.pessoas;
              const rawCharges = (sale as { cobrancas_pix?: PixChargeSummary[] | null }).cobrancas_pix ?? [];
              const activeCharge = rawCharges.find((charge) => charge.status === 'ativa');
              return <tr key={sale.id}>
                <td>{product?.titulo ?? 'Produto removido'}</td>
                <td>{person?.nome ?? '—'}</td>
                <td>{sale.quantidade}</td>
                <td>{sale.valor_total == null ? '—' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(sale.valor_total)}</td>
                <td>{sale.criado_em ? new Date(sale.criado_em).toLocaleDateString('pt-BR') : '—'}</td>
                <td>
                  {activeCharge ? (
                    <div className="module-grid align-start">
                      <div>
                        <div className="text-sm-muted">txid: <code>{activeCharge.txid}</code></div>
                        <input
                          type="text"
                          readOnly
                          aria-label="Código Pix copia e cola"
                          value={activeCharge.copia_e_cola}
                        />
                      </div>
                      {isMockMode && (
                        <form action={simulatePixPayment}>
                          <input type="hidden" name="txid" value={activeCharge.txid} />
                          <button type="submit" className="profile-form-btn profile-form-btn-primary">
                            Confirmar Pix (sandbox)
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <form action={generatePix}>
                      <input type="hidden" name="movimento_id" value={sale.id} />
                      <button type="submit" className="admin-btn admin-btn-secondary">
                        Gerar Pix Stone
                      </button>
                    </form>
                  )}
                </td>
                <td><form action={receive} className="module-grid align-start">
                  <input type="hidden" name="movimento_id" value={sale.id} />
                  <select name="forma_pagamento" required defaultValue=""><option value="" disabled>Forma de pagamento</option><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao_credito">Cartão de crédito</option><option value="cartao_debito">Cartão de débito</option><option value="cheque">Cheque</option><option value="transferencia">Transferência</option></select>
                  <button type="submit" className="profile-form-btn profile-form-btn-primary">Confirmar</button>
                </form></td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
