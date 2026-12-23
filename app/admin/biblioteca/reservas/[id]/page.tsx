import { redirect } from 'next/navigation';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getReservaById, cancelarReserva, confirmarReserva, getExemplaresdisponiveisParaReserva } from '../actions';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { LgpdFormNotice } from '@/components/lgpd/lgpd-form-notice';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = {
  title: 'Reserva - Admin GEEF',
};

type ReservaDetalhe = {
  id: string;
  posicao_fila: number;
  criado_em: string;
  status: 'aguardando' | 'confirmado' | 'retirado' | 'cancelado';
  exemplar_id: string | null;
  obra_id: string;
  pessoas?: { nome?: string | null } | null;
  obras?: { titulo?: string | null; autor?: string | null } | null;
  exemplares?: { codigo?: string | null } | Array<{ codigo?: string | null }> | null;
};

type ExemplarReserva = {
  id: string;
  codigo: string;
  situacao: string;
  situacao_config?: { nome: string; impede_emprestimo: boolean; controlado_circulacao: boolean } | Array<{ nome: string; impede_emprestimo: boolean; controlado_circulacao: boolean }> | null;
};

async function handleCancel(formData: FormData) {
  'use server';
  const id = String(formData.get('reserva_id') ?? '');

  try {
    const result = await cancelarReserva(id);
    if (!result.success) throw new Error('A reserva não foi cancelada.');
  } catch (error) {
    console.error('Erro ao cancelar reserva:', error);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/reservas', { variant: 'error', message: 'Não foi possível cancelar a reserva.' }));
  }
  redirect(buildFlashNoticeUrl('/admin/biblioteca/reservas', { variant: 'success', message: 'Reserva cancelada.' }));
}

async function handleConfirm(formData: FormData) {
  'use server';
  const id = String(formData.get('reserva_id') ?? '');

  try {
    const exemplar_id = formData.get('exemplar_id') as string;
    const result = await confirmarReserva(id, exemplar_id);
    if (!result.success) throw new Error('A reserva não foi confirmada.');
  } catch (error) {
    console.error('Erro ao confirmar reserva:', error);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/reservas', { variant: 'error', message: 'Não foi possível confirmar a reserva.' }));
  }
  redirect(buildFlashNoticeUrl('/admin/biblioteca/reservas', { variant: 'success', message: 'Reserva confirmada.' }));
}

async function ReservaContent({ id }: { id: string }) {
  const reserva = (await getReservaById(id)) as ReservaDetalhe | null;
  if (!reserva) {
    notFound();
  }
  const exemplares = (await getExemplaresdisponiveisParaReserva(reserva.obra_id)) as ExemplarReserva[];
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const situationFor = (exemplar: ExemplarReserva) => Array.isArray(exemplar.situacao_config) ? exemplar.situacao_config[0] : exemplar.situacao_config;
  const exemplaresDisponiveis = exemplares.filter((e) => {
    const status = situationFor(e);
    return status && !status.impede_emprestimo && !status.controlado_circulacao;
  });
  const reservedCopy = Array.isArray(reserva.exemplares) ? reserva.exemplares[0] : reserva.exemplares;

  const diasEsperando = Math.floor(
    (new Date().getTime() - new Date(reserva.criado_em).getTime()) / (1000 * 60 * 60 * 24)
  );

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Reserva #{reserva.posicao_fila}</h1>
          <p className="admin-page-subtitle">{reserva.obras?.titulo}</p>
        </div>
        {canOperate && reserva.status === 'aguardando' && <form action={handleCancel}>
          <input type="hidden" name="reserva_id" value={id} />
          <button
            type="submit"
            className="admin-btn admin-btn-secondary admin-btn-danger"
          >
            ✕ Cancelar Reserva
          </button>
        </form>}
      </div>

      {/* Info Box */}
      <div className="admin-card panel-accent-card">
        <div className="area-panel-grid grid-auto-220">
          <div>
            <p className="text-xs-muted">Pessoa</p>
            <p className="text-sm-500">
              {reserva.pessoas?.nome}
            </p>
          </div>
          <div>
            <p className="text-xs-muted">Espera</p>
            <p className="text-sm-500">
              {diasEsperando} dias
            </p>
          </div>
          <div>
            <p className="text-xs-muted">Exemplares Disponíveis</p>
            <p className="text-sm-500">
              {exemplaresDisponiveis.length}
            </p>
          </div>
        </div>
      </div>

      {/* Confirmação */}
      {canOperate && reserva.status === 'aguardando' && exemplaresDisponiveis.length > 0 && (
        <div className="admin-card form-panel-centered-sm mb-2">
          <h2 className="form-card-title">Confirmar Reserva</h2>
          <p className="text-sm-muted">
            Exemplar disponível detectado. Confirme a reserva selecionando o exemplar.
          </p>

          <form action={handleConfirm}>
            <input type="hidden" name="reserva_id" value={id} />
            <LgpdFormNotice text="Usamos estes dados para confirmar a reserva e manter a fila de espera." />
            <div className="admin-form-group">
              <label>Exemplar Disponível *</label>
              <select
                name="exemplar_id"
                required
                className="profile-form-input"
              >
                <option value="">— Selecione —</option>
                {exemplaresDisponiveis.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.codigo}
                    </option>
                  ))
                }
              </select>
            </div>

            <div className="form-actions-row">
              <button type="submit" className="admin-btn admin-btn-primary">
                ✅ Confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {reserva.status === 'confirmado' && <div className="admin-card panel-accent-card">
        <h2 className="form-card-title">Reserva aguardando retirada</h2>
        <p className="text-sm-muted">Exemplar {reservedCopy?.codigo ?? 'vinculado'} está reservado para esta pessoa.</p>
        {canOperate && <Link href={`/admin/biblioteca/emprestimos/novo?reserva_id=${encodeURIComponent(reserva.id)}`} className="admin-btn admin-btn-primary">
          Registrar retirada e criar empréstimo
        </Link>}
      </div>}

      {/* Detalhes */}
      <div className="admin-card form-panel-centered-sm">
        <h2 className="form-card-title">Detalhes</h2>

        <div className="area-panel-grid grid-auto-220">
          <div>
            <p className="text-xs-muted">Obra</p>
            <p className="text-sm-500">
              {reserva.obras?.titulo}
            </p>
            {reserva.obras?.autor && (
              <p className="text-xs-muted mt-035">
                {reserva.obras.autor}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs-muted">Data Reserva</p>
            <p className="text-sm-500">
              {new Date(reserva.criado_em).toLocaleDateString('pt-BR', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </div>
        </div>

        <div className="content-surface-note-bordered">
          <p className="text-xs-muted">Exemplares</p>
          <div className="atendimento-list mt-075">
            {exemplares.map((e) => (
              <div
                key={e.id}
                className="profile-panel"
              >
                <span>{e.codigo}</span>
                <span className={situationFor(e) && !situationFor(e)?.impede_emprestimo ? 'inline-status inline-status-success' : 'inline-status inline-status-primary'}>
                  {situationFor(e)?.nome ?? e.situacao}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="form-actions-row">
          <Link href="/admin/biblioteca/reservas" className="admin-btn admin-btn-secondary">
            ← Voltar
          </Link>
        </div>
      </div>
    </div>
  );
}

type ReservaParams = {
  id: string;
};

export default async function ReservaPage({ params }: { params: Promise<ReservaParams> }) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <ReservaContent id={resolvedParams.id} />
    </Suspense>
  );
}
