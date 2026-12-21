import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getVendasPendentes, receberVendaPendente } from '../actions';

export const metadata = { title: 'Receber vendas pendentes - Livraria GEEF' };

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

export default async function VendasPendentesPage() {
  const sales = await getVendasPendentes();
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Vendas pendentes</h1><p className="admin-page-subtitle">Registre o pagamento e envie a origem ao razão financeiro.</p></div></div>
      <section className="area-section">
        {sales.length === 0 ? <div className="area-empty"><p>Não há vendas pendentes.</p></div> : (
          <div className="table-surface"><table className="admin-table">
            <thead><tr><th>Produto</th><th>Comprador</th><th>Quantidade</th><th>Valor</th><th>Data</th><th>Recebimento</th></tr></thead>
            <tbody>{sales.map((sale) => {
              const product = Array.isArray(sale.produtos_livraria) ? sale.produtos_livraria[0] : sale.produtos_livraria;
              const person = Array.isArray(sale.pessoas) ? sale.pessoas[0] : sale.pessoas;
              return <tr key={sale.id}>
                <td>{product?.titulo ?? 'Produto removido'}</td>
                <td>{person?.nome ?? '—'}</td>
                <td>{sale.quantidade}</td>
                <td>{sale.valor_total == null ? '—' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(sale.valor_total)}</td>
                <td>{sale.criado_em ? new Date(sale.criado_em).toLocaleDateString('pt-BR') : '—'}</td>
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
