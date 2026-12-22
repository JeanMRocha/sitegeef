import { redirect } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getBibliotecaMultasPendentes, registrarPagamentoMultaBiblioteca } from '../actions';
import { summarizeLibraryFinePayments } from '@/lib/biblioteca/fine-payments';

export const metadata = { title: 'Multas da Biblioteca - Financeiro GEEF' };

async function pay(formData: FormData) {
  'use server';
  const result = await registrarPagamentoMultaBiblioteca(
    String(formData.get('multa_id') ?? ''),
    String(formData.get('valor') ?? ''),
    String(formData.get('forma_pagamento') ?? ''),
    String(formData.get('chave_idempotencia') ?? ''),
  );
  redirect(buildFlashNoticeUrl('/admin/financeiro/multas-biblioteca', result.success
    ? { variant: 'success', message: 'Parcela da multa registrada.' }
    : { variant: 'error', message: 'Não foi possível registrar o pagamento.' }));
}

export default async function BibliotecaFinesFinancePage() {
  const fines = await getBibliotecaMultasPendentes();
  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Multas pendentes da Biblioteca</h1>
          <p className="admin-page-subtitle">Registre pagamentos integrais ou parciais; cada parcela conciliada entra no razão financeiro.</p>
        </div>
      </div>
      <section className="area-section">
        {!fines.length ? (
          <div className="area-empty"><p>Não há multas pendentes.</p></div>
        ) : (
          <div className="table-surface">
            <table className="admin-table">
              <thead>
                <tr><th>Leitor</th><th>Dias em atraso</th><th>Valor/dia</th><th>Total</th><th>Pago</th><th>Saldo</th><th>Gerada em</th><th>Parcelas</th><th>Recebimento</th></tr>
              </thead>
              <tbody>{fines.map((fine) => {
                const person = Array.isArray(fine.pessoas) ? fine.pessoas[0] : fine.pessoas;
                const payments = fine.biblioteca_multa_pagamentos ?? [];
                const { paid, balance } = summarizeLibraryFinePayments(fine.valor_total, payments);
                const currency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
                return (
                  <tr key={fine.id}>
                    <td>{person?.nome ?? '—'}</td>
                    <td>{fine.dias_atraso}</td>
                    <td>{currency(fine.valor_diario)}</td>
                    <td>{currency(fine.valor_total)}</td>
                    <td>{currency(paid)}</td>
                    <td>{currency(balance)}</td>
                    <td>{new Date(fine.criada_em).toLocaleDateString('pt-BR')}</td>
                    <td>
                      {payments.length ? (
                        <details>
                          <summary>{payments.length} parcela(s)</summary>
                          <ul>{payments.map((payment: { id: string; valor: number | string; forma_pagamento: string; registrado_em: string }) => (
                            <li key={payment.id}>
                              {currency(Number(payment.valor))} · {payment.forma_pagamento} · {new Date(payment.registrado_em).toLocaleString('pt-BR')}
                            </li>
                          ))}</ul>
                        </details>
                      ) : '—'}
                    </td>
                    <td>
                      <form action={pay} className="module-grid align-start">
                        <input type="hidden" name="multa_id" value={fine.id} />
                        <input type="hidden" name="chave_idempotencia" value={randomUUID()} />
                        <label className="profile-form-field">
                          <span>Valor recebido</span>
                          <input name="valor" type="number" min="0.01" max={balance.toFixed(2)} step="0.01" defaultValue={balance.toFixed(2)} required />
                        </label>
                        <select name="forma_pagamento" required defaultValue="">
                          <option value="" disabled>Forma de pagamento</option>
                          <option value="dinheiro">Dinheiro</option>
                          <option value="pix">Pix</option>
                          <option value="cartao_credito">Cartão de crédito</option>
                          <option value="cartao_debito">Cartão de débito</option>
                          <option value="cheque">Cheque</option>
                          <option value="transferencia">Transferência</option>
                        </select>
                        <button type="submit" className="profile-form-btn profile-form-btn-primary">Registrar parcela</button>
                      </form>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
