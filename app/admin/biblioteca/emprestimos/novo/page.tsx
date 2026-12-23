import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { createEmprestimo, getPessoasDisponiveis, getExemplaresdisponveisParaEmprestimo } from '../actions';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { LgpdFormNotice } from '@/components/lgpd/lgpd-form-notice';
import { PersonSelectWithCardLookup } from './person-select-with-card-lookup';
import { getReservaById } from '../../reservas/actions';

export const metadata = {
  title: 'Novo Empréstimo - Admin GEEF',
};

type PessoaOption = {
  id: string;
  nome: string;
};

type ExemplarOption = {
  id: string;
  codigo: string;
  obra?: {
    titulo?: string | null;
  } | null;
};

type ReservationForCheckout = {
  id: string;
  status: string;
  pessoa_id: string;
  exemplar_id: string | null;
  pessoas?: { nome?: string | null } | null;
  obras?: { titulo?: string | null } | null;
  exemplares?: { codigo?: string | null } | Array<{ codigo?: string | null }> | null;
};

async function handleSubmit(formData: FormData) {
  'use server';

  let emprestimo: { id: string } | null = null;
  try {
    emprestimo = await createEmprestimo({
      exemplar_id: formData.get('exemplar_id') as string,
      pessoa_id: formData.get('pessoa_id') as string,
      data_retirada: (formData.get('data_retirada') as string) || undefined,
      prazo_devolucao: (formData.get('prazo_devolucao') as string) || undefined,
    });
  } catch (error) {
    console.error('Erro ao criar empréstimo:', error);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/emprestimos', { variant: 'error', message: 'Não foi possível criar o empréstimo.' }));
    return;
  }

  if (!emprestimo) {
    redirect(buildFlashNoticeUrl('/admin/biblioteca/emprestimos', { variant: 'error', message: 'Não foi possível criar o empréstimo.' }));
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${emprestimo.id}`, { variant: 'success', message: 'Empréstimo criado.' }));
}

export default async function NovoEmprestimoPage({ searchParams }: { searchParams: Promise<{ reserva_id?: string }> }) {
  const { reserva_id: reservationId } = await searchParams;
  const reservation = reservationId ? await getReservaById(reservationId) as ReservationForCheckout | null : null;
  if (reservationId && (!reservation || reservation.status !== 'confirmado' || !reservation.exemplar_id)) {
    notFound();
  }
  const pessoas = (await getPessoasDisponiveis()) as PessoaOption[];
  const exemplares = (await getExemplaresdisponveisParaEmprestimo()) as ExemplarOption[];
  const reservedCopy = reservation
    ? (Array.isArray(reservation.exemplares) ? reservation.exemplares[0] : reservation.exemplares)
    : undefined;
  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Novo Empréstimo</h1>
          <p className="admin-page-subtitle">Registre um novo empréstimo de exemplar</p>
        </div>
      </div>

      {/* Form */}
      <div className="admin-card form-panel-centered-sm">
        <form action={handleSubmit}>
          <LgpdFormNotice text="Usamos os dados para registrar o empréstimo e manter o controle de devolução." />
          {reservation ? <div className="admin-card">
            <p><strong>Retirada de reserva confirmada</strong></p>
            <p>{reservation.pessoas?.nome} · {reservation.obras?.titulo} · Exemplar {reservedCopy?.codigo ?? 'reservado'}</p>
            <input type="hidden" name="pessoa_id" value={reservation.pessoa_id} />
            <input type="hidden" name="exemplar_id" value={reservation.exemplar_id ?? ''} />
          </div> : <>
            <PersonSelectWithCardLookup people={pessoas} />

          <div className="admin-form-group">
            <label>Exemplar Disponível *</label>
            <select
              name="exemplar_id"
              required
              className="profile-form-input"
            >
              <option value="">— Selecione —</option>
              {exemplares.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.obra?.titulo} ({e.codigo})
                </option>
              ))}
            </select>
          </div>
          </>}

          <div className="admin-form-group">
            <label>Data de Retirada</label>
            <input
              type="date"
              name="data_retirada"
              defaultValue={new Date().toISOString().split('T')[0]}
            />
          </div>

          <div className="admin-form-group">
            <label>Prazo de Devolução (opcional)</label>
            <input
              type="date"
              name="prazo_devolucao"
              defaultValue=""
            />
            <p className="text-sm-muted">Deixe em branco para aplicar automaticamente a regra do tipo de associação, material e coleção. Uma data informada não pode ultrapassar o prazo permitido. Fechamentos cadastrados prorrogam o vencimento para o próximo dia aberto.</p>
          </div>

          <div className="form-actions-row">
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Registrar Empréstimo
            </button>
            <Link href="/admin/biblioteca/emprestimos" className="admin-btn admin-btn-secondary">
              ❌ Cancelar
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
