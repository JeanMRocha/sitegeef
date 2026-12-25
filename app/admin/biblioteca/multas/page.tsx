import Link from 'next/link';
import { getBibliotecaMultas } from '../actions';
import { summarizeLibraryFinePayments } from '@/lib/biblioteca/fine-payments';

export const metadata = { title: 'Multas da Biblioteca GEEF' };

export default async function BibliotecaMultasPage() {
  const fines = await getBibliotecaMultas();
  const currency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Multas da Biblioteca</h1><p className="admin-page-subtitle">Cobranças por atraso, saldo pendente e histórico de parcelas.</p></div><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link></div>
      <section className="area-section">
        {!fines.length ? <div className="area-empty"><p>Não há multas registradas. A multa automática fica desativada quando o valor diário é zero.</p></div> : <div className="table-surface"><table className="admin-table">
          <thead><tr><th>Leitor</th><th>Dias</th><th>Valor diário</th><th>Total</th><th>Pago</th><th>Saldo</th><th>Status</th><th>Data</th><th>Parcelas</th></tr></thead>
          <tbody>{fines.map((fine) => {
            const person = Array.isArray(fine.pessoas) ? fine.pessoas[0] : fine.pessoas;
            const payments = fine.biblioteca_multa_pagamentos ?? [];
            const { paid, balance } = summarizeLibraryFinePayments(fine.valor_total, payments);
            return <tr key={fine.id}>
              <td>{person?.nome ?? '—'}</td>
              <td>{fine.dias_atraso}</td>
              <td>{currency(fine.valor_diario)}</td>
              <td>{currency(fine.valor_total)}</td>
              <td>{currency(paid)}</td>
              <td>{currency(balance)}</td>
              <td>{fine.status === 'paga' ? 'Paga' : 'Pendente'}</td>
              <td>{new Date(fine.criada_em).toLocaleDateString('pt-BR')}</td>
              <td>{payments.length ? <details>
                <summary>{payments.length} parcela(s)</summary>
                <ul>{payments.map((payment: { id: string; valor: number | string; forma_pagamento: string; registrado_em: string }) => (
                  <li key={payment.id}>
                    {currency(Number(payment.valor))} · {payment.forma_pagamento} · {new Date(payment.registrado_em).toLocaleString('pt-BR')}
                  </li>
                ))}</ul>
              </details> : '—'}</td>
            </tr>;
          })}</tbody>
        </table></div>}
      </section>
    </div>
  );
}
