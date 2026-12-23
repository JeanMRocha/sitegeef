import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { getEmprestimoById, getEmprestimoEventos, getEffectiveBibliotecaLoanRules, updateEmprestimo, devolverEmprestimo } from '../actions';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { LgpdFormNotice } from '@/components/lgpd/lgpd-form-notice';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';

export const metadata = {
  title: 'Detalhes do Empréstimo - Admin GEEF',
};

type EmprestimoDetalhe = {
  id: string;
  pessoa_id: string;
  exemplar_id: string;
  data_retirada: string;
  prazo_devolucao: string;
  renovacoes?: number;
  status: string;
  data_devolucao?: string | null;
  observacao?: string | null;
  pessoas?: {
    nome?: string | null;
    email?: string | null;
  } | null;
  exemplares?: {
    codigo?: string | null;
    obra?: {
      titulo?: string | null;
    } | null;
  } | null;
};

async function handleUpdate(formData: FormData) {
  'use server';
  const id = String(formData.get('emprestimo_id') ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    redirect('/admin/biblioteca/emprestimos');
  }
  let result: { success: boolean };
  try {
    result = await updateEmprestimo(id, {
      prazo_devolucao: (formData.get('prazo_devolucao') as string) || undefined,
      observacao: (formData.get('observacao') as string) || undefined,
    });
  } catch (error) {
    console.error('Erro ao atualizar empréstimo:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, { variant: 'error', message: 'Não foi possível salvar o empréstimo.' }));
  }
  if (!result.success) redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, { variant: 'error', message: 'Não foi possível renovar. Verifique o limite e o prazo atual.' }));
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, { variant: 'success', message: 'Empréstimo renovado.' }));
}

async function handleDevolver(formData: FormData) {
  'use server';
  const id = String(formData.get('emprestimo_id') ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    redirect('/admin/biblioteca/emprestimos');
  }
  try {
    await devolverEmprestimo(id);
  } catch (error) {
    console.error('Erro ao devolver exemplar:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, { variant: 'error', message: 'Não foi possível registrar a devolução.' }));
  }
  redirect(buildFlashNoticeUrl('/admin/biblioteca/emprestimos', { variant: 'success', message: 'Devolução registrada.' }));
}

async function EmprestimoContent({ id }: { id: string }) {
  const emprestimo = (await getEmprestimoById(id)) as EmprestimoDetalhe | null;
  if (!emprestimo) {
    notFound();
  }
  const [eventos, rules] = await Promise.all([
    getEmprestimoEventos(id),
    getEffectiveBibliotecaLoanRules(emprestimo.pessoa_id, emprestimo.exemplar_id),
  ]);
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const canMutate = canOperate && emprestimo.status === 'em_aberto';
  const today = new Date().toISOString().split('T')[0];
  const vencido = emprestimo.prazo_devolucao < today;

  const diasAtraso = vencido
    ? Math.floor((new Date(today).getTime() - new Date(emprestimo.prazo_devolucao).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Empréstimo</h1>
          <p className="admin-page-subtitle">{emprestimo.exemplares?.obra?.titulo}</p>
        </div>
        <Link href={`/admin/biblioteca/emprestimos/${id}/comprovante`} className="admin-btn admin-btn-secondary">Comprovante imprimível</Link>
        {canMutate && <form action={handleDevolver}>
          <input type="hidden" name="emprestimo_id" value={id} />
          <ConfirmSubmitButton className="admin-btn admin-btn-primary" message="Confirmar devolução do exemplar?">
            📥 Registrar Devolução
          </ConfirmSubmitButton>
        </form>}
      </div>

      {/* Info Box */}
      <div className={`admin-card panel-accent-card ${vencido ? 'content-surface-note-danger' : ''}`}>
        <div className="area-panel-grid grid-auto-220 align-start">
          <div>
            <p className="text-xs-muted">Pessoa</p>
            <p className="text-sm-500">
              {emprestimo.pessoas?.nome}
            </p>
          </div>
          <div>
            <p className="text-xs-muted">Código</p>
            <p className="text-sm-500">
              {emprestimo.exemplares?.codigo}
            </p>
          </div>
          <div>
            <p className="text-xs-muted">Status</p>
            <p>
              <span className={vencido ? 'inline-status inline-status-danger' : 'inline-status inline-status-warning'}>
                {vencido ? 'Vencido' : 'Em aberto'}
              </span>
            </p>
          </div>
          {vencido && (
            <div>
              <p className="text-xs-muted">Dias Atraso</p>
              <p className="text-sm-500 text-danger">
                {diasAtraso} dias
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Datas */}
      {canMutate ? <div className="admin-card form-panel-centered-sm">
        <h2 className="form-card-title">Datas</h2>

        <div className="area-panel-grid grid-auto-220">
          <div>
            <p className="text-xs-muted">Retirada</p>
            <p className="text-sm-500">
              {new Date(emprestimo.data_retirada + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <div>
            <p className="text-xs-muted">Prazo Devolução</p>
            <p className={vencido ? 'text-sm-500 text-danger' : 'text-sm-500'}>
              {new Date(emprestimo.prazo_devolucao + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <div>
            <p className="text-xs-muted">Renovações</p>
            <p className="text-sm-500">{emprestimo.renovacoes ?? 0} de {rules?.max_renovacoes ?? 0}</p>
          </div>
        </div>
      </div> : <p className="text-sm-muted">{emprestimo.status === 'em_aberto' ? 'Devolução e renovação disponíveis para operadores da Biblioteca.' : 'Este empréstimo está encerrado e não pode ser renovado.'}</p>}

      {/* Edit Form */}
      <div className="admin-card form-panel-centered-sm">
        <h2 className="form-card-title">Renovar Empréstimo</h2>
        <p className="text-sm-muted">Cada envio consome uma renovação. O novo prazo precisa ser posterior ao atual; se cair em fechamento cadastrado, será ajustado para o próximo dia aberto.</p>

        <form action={handleUpdate}>
          <input type="hidden" name="emprestimo_id" value={id} />
          <LgpdFormNotice text="Usamos estes dados para controlar a devolução e o histórico do empréstimo." />
          <div className="admin-form-group">
            <label>Novo Prazo de Devolução</label>
            <input
              type="date"
              name="prazo_devolucao"
              defaultValue={emprestimo.prazo_devolucao}
            />
          </div>

          <div className="admin-form-group">
            <label>Observação</label>
            <textarea
              name="observacao"
              rows={3}
              defaultValue={emprestimo.observacao || ''}
              placeholder="Motivo ou observação da renovação"
              className="profile-input"
            />
          </div>

          <div className="form-actions-row">
            <button type="submit" className="admin-btn admin-btn-primary">
              Renovar empréstimo
            </button>
            <Link href="/admin/biblioteca/emprestimos" className="admin-btn admin-btn-secondary">
              ← Voltar
            </Link>
          </div>
        </form>
      </div>

      <div className="admin-card form-panel-centered-sm">
        <h2 className="form-card-title">Histórico de alterações</h2>
        {eventos.length === 0 ? <p className="text-sm-muted">Nenhum evento registrado.</p> : (
          <ol className="admin-list">
            {eventos.map((evento) => (
              <li key={evento.id}>
                <strong>{evento.tipo === 'criado' ? 'Empréstimo criado' : evento.tipo === 'devolvido' ? 'Devolução registrada' : 'Dados alterados'}</strong>
                <span> · {new Date(evento.ocorrido_em).toLocaleString('pt-BR')}</span>
                {evento.ator_id && <p className="text-xs-muted">Responsável: {evento.ator_id}</p>}
                {evento.dados_anteriores?.prazo_devolucao !== evento.dados_novos?.prazo_devolucao && (
                  <p className="text-xs-muted">Prazo: {evento.dados_anteriores?.prazo_devolucao ?? '—'} → {evento.dados_novos?.prazo_devolucao ?? '—'}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

type EmprestimoParams = {
  id: string;
};

export default async function EmprestimoPage({ params }: { params: Promise<EmprestimoParams> }) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <EmprestimoContent id={resolvedParams.id} />
    </Suspense>
  );
}
