import Link from 'next/link';
import { getBibliotecaMultas } from '../actions';

export const metadata = { title: 'Multas da Biblioteca GEEF' };

export default async function BibliotecaMultasPage() {
  const fines = await getBibliotecaMultas();
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Multas da Biblioteca</h1><p className="admin-page-subtitle">Cobranças geradas por atraso conforme a regra configurada.</p></div><Link href="/admin/biblioteca" className="profile-form-btn profile-form-btn-secondary">Voltar à Biblioteca</Link></div>
      <section className="area-section">
        {!fines.length ? <div className="area-empty"><p>Não há multas registradas. A multa automática fica desativada quando o valor diário é zero.</p></div> : <div className="table-surface"><table className="admin-table">
          <thead><tr><th>Leitor</th><th>Dias</th><th>Valor diário</th><th>Total</th><th>Status</th><th>Data</th></tr></thead>
          <tbody>{fines.map((fine) => {
            const person = Array.isArray(fine.pessoas) ? fine.pessoas[0] : fine.pessoas;
            return <tr key={fine.id}><td>{person?.nome ?? '—'}</td><td>{fine.dias_atraso}</td><td>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fine.valor_diario)}</td><td>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fine.valor_total)}</td><td>{fine.status === 'paga' ? 'Paga' : 'Pendente'}</td><td>{new Date(fine.criada_em).toLocaleDateString('pt-BR')}</td></tr>;
          })}</tbody>
        </table></div>}
      </section>
    </div>
  );
}
