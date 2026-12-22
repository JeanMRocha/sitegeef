import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEmprestimoComprovante } from '../../actions';
import { PrintLoanReceiptButton } from './print-button';

export const metadata = { title: 'Comprovante de circulação - Biblioteca GEEF' };

export default async function LoanReceiptPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const loan = await getEmprestimoComprovante(id) as {
    id: string;
    data_retirada: string;
    prazo_devolucao: string;
    data_devolucao?: string | null;
    status: string;
    pessoas?: { nome?: string | null } | null;
    exemplares?: { codigo?: string | null; obra?: { titulo?: string | null; autor?: string | null } | null } | null;
  } | null;
  if (!loan) notFound();
  const devolucao = query.tipo === 'devolucao' && loan.status === 'devolvido';
  const date = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <main className="library-receipt-page">
      <div className="library-receipt-toolbar">
        <Link className="profile-form-btn profile-form-btn-secondary" href="/admin/biblioteca/devolucao-rapida">Voltar à devolução rápida</Link>
        <PrintLoanReceiptButton />
      </div>
      <article className="library-circulation-receipt" aria-labelledby="library-receipt-title">
        <header className="library-receipt-heading">
          <p className="eyebrow">Biblioteca do Grupo Espírita Elias Francis</p>
          <h1 id="library-receipt-title">Comprovante de {devolucao ? 'devolução' : 'empréstimo'}</h1>
          <p>Registro de circulação · {loan.status === 'devolvido' ? 'Devolvido' : 'Em aberto'}</p>
        </header>
        <dl className="library-receipt-details">
          <div><dt>Pessoa</dt><dd>{loan.pessoas?.nome ?? '—'}</dd></div>
          <div><dt>Obra</dt><dd>{loan.exemplares?.obra?.titulo ?? '—'}</dd></div>
          {loan.exemplares?.obra?.autor && <div><dt>Autoria</dt><dd>{loan.exemplares.obra.autor}</dd></div>}
          <div><dt>Código do exemplar</dt><dd>{loan.exemplares?.codigo ?? '—'}</dd></div>
          <div><dt>Data da retirada</dt><dd>{date(loan.data_retirada)}</dd></div>
          <div><dt>Prazo de devolução</dt><dd>{date(loan.prazo_devolucao)}</dd></div>
          {loan.data_devolucao && <div><dt>Data da devolução</dt><dd>{date(loan.data_devolucao)}</dd></div>}
        </dl>
        <p className="library-receipt-note">Guarde este comprovante para consulta. A data de devolução registrada no sistema prevalece em caso de divergência.</p>
        <footer className="library-receipt-signatures">
          <div><span>{loan.pessoas?.nome ?? 'Pessoa associada'}</span><small>Pessoa</small></div>
          <div><span>Biblioteca GEEF</span><small>Responsável pelo atendimento</small></div>
        </footer>
        <p className="library-receipt-reference">Registro {loan.id.slice(0, 8).toUpperCase()} · Emitido em {new Date().toLocaleString('pt-BR')}</p>
      </article>
    </main>
  );
}
