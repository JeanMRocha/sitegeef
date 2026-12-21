import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getBibliotecaMultasPendentes, registrarPagamentoMultaBiblioteca } from '../actions';

export const metadata = { title: 'Multas da Biblioteca - Financeiro GEEF' };

async function pay(formData: FormData) {
  'use server';
  const result = await registrarPagamentoMultaBiblioteca(String(formData.get('multa_id') ?? ''), String(formData.get('forma_pagamento') ?? ''));
  redirect(buildFlashNoticeUrl('/admin/financeiro/multas-biblioteca', result.success
    ? { variant: 'success', message: 'Pagamento da multa registrado.' }
    : { variant: 'error', message: 'Não foi possível registrar o pagamento.' }));
}

export default async function BibliotecaFinesFinancePage() {
  const fines = await getBibliotecaMultasPendentes();
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Multas pendentes da Biblioteca</h1><p className="admin-page-subtitle">O pagamento confirmado cria um lançamento idempotente no razão.</p></div></div>
      <section className="area-section">
        {!fines.length ? <div className="area-empty"><p>Não há multas pendentes.</p></div> : <div className="table-surface"><table className="admin-table">
          <thead><tr><th>Leitor</th><th>Dias em atraso</th><th>Valor/dia</th><th>Total</th><th>Gerada em</th><th>Recebimento</th></tr></thead>
          <tbody>{fines.map((fine) => {
            const person = Array.isArray(fine.pessoas) ? fine.pessoas[0] : fine.pessoas;
            return <tr key={fine.id}><td>{person?.nome ?? '—'}</td><td>{fine.dias_atraso}</td><td>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fine.valor_diario)}</td><td>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fine.valor_total)}</td><td>{new Date(fine.criada_em).toLocaleDateString('pt-BR')}</td><td><form action={pay} className="module-grid align-start"><input type="hidden" name="multa_id" value={fine.id} /><select name="forma_pagamento" required defaultValue=""><option value="" disabled>Forma de pagamento</option><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao_credito">Cartão de crédito</option><option value="cartao_debito">Cartão de débito</option><option value="cheque">Cheque</option><option value="transferencia">Transferência</option></select><button type="submit" className="profile-form-btn profile-form-btn-primary">Confirmar</button></form></td></tr>;
          })}</tbody>
        </table></div>}
      </section>
    </div>
  );
}
