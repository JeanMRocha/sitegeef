import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { getEmprestimoById, getEmprestimoEventos, getEmprestimoReconciliacoes, getEffectiveBibliotecaLoanRules, updateEmprestimo, devolverEmprestimo, abrirReconciliacaoEmprestimo, resolverReconciliacaoEmprestimo } from '../actions';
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

async function handleAbrirReconciliacao(formData: FormData) {
  'use server';
  const id = String(formData.get('emprestimo_id') ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) redirect('/admin/biblioteca/emprestimos');
  let success = false;
  try {
    const result = await abrirReconciliacaoEmprestimo({
      emprestimoId: id,
      categoria: String(formData.get('categoria') ?? ''),
      resumo: String(formData.get('resumo') ?? ''),
      detalhes: String(formData.get('detalhes') ?? ''),
    });
    success = result.success;
  } catch (error) {
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, { variant: 'error', message: 'Não foi possível registrar a divergência.' }));
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, success
    ? { variant: 'success', message: 'Divergência adicionada ao histórico de reconciliação.' }
    : { variant: 'error', message: 'Confira os campos e tente novamente.' }));
}

async function handleResolverReconciliacao(formData: FormData) {
  'use server';
  const id = String(formData.get('emprestimo_id') ?? '');
  const reconciliationId = String(formData.get('reconciliacao_id') ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reconciliationId)) redirect('/admin/biblioteca/emprestimos');
  let success = false;
  try {
    const result = await resolverReconciliacaoEmprestimo({
      emprestimoId: id,
      reconciliacaoId: reconciliationId,
      resolucao: String(formData.get('resolucao') ?? ''),
    });
    success = result.success;
  } catch (error) {
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, { variant: 'error', message: 'Não foi possível encerrar a reconciliação.' }));
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/emprestimos/${id}`, success
    ? { variant: 'success', message: 'Reconciliação encerrada e registrada no histórico.' }
    : { variant: 'error', message: 'A reconciliação pode já estar encerrada. Atualize a página.' }));
}

async function EmprestimoContent({ id }: { id: string }) {
  const emprestimo = (await getEmprestimoById(id)) as EmprestimoDetalhe | null;
  if (!emprestimo) {
    notFound();
  }
  const [eventos, rules, reconciliacoes] = await Promise.all([
    getEmprestimoEventos(id),
    getEffectiveBibliotecaLoanRules(emprestimo.pessoa_id, emprestimo.exemplar_id),
    getEmprestimoReconciliacoes(id),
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

      <section className="admin-card form-panel-centered-sm" aria-labelledby="loan-history-reconciliation">
        <h2 id="loan-history-reconciliation" className="form-card-title">Reconciliação do histórico</h2>
        <p className="text-sm-muted">Registre divergências e como foram verificadas. Esta ferramenta não altera datas, status ou multas; ajustes com efeito financeiro devem ser tratados também pelo Financeiro.</p>
        {canOperate && <form action={handleAbrirReconciliacao} className="module-grid align-start">
          <input type="hidden" name="emprestimo_id" value={id} />
          <label className="profile-form-field"><span>Categoria</span><select className="profile-form-input" name="categoria" defaultValue="dados_historicos"><option value="dados_historicos">Dados históricos</option><option value="data_retirada">Data de retirada</option><option value="prazo_devolucao">Prazo de devolução</option><option value="devolucao">Devolução</option><option value="exemplar">Exemplar</option><option value="pessoa">Pessoa</option><option value="multa_financeiro">Multa / Financeiro</option><option value="outro">Outro</option></select></label>
          <label className="profile-form-field"><span>Resumo (10 a 200 caracteres)</span><input className="profile-form-input" name="resumo" minLength={10} maxLength={200} required /></label>
          <label className="profile-form-field"><span>Detalhes da divergência (10 a 2.000 caracteres)</span><textarea className="profile-form-input" name="detalhes" minLength={10} maxLength={2000} rows={4} required /></label>
          <p className="text-xs-muted">Não inclua dados pessoais sensíveis. O sistema guarda operador, horário e todas as resoluções.</p>
          <button type="submit" className="admin-btn admin-btn-primary">Registrar divergência</button>
        </form>}
        {reconciliacoes.length === 0 ? <p className="text-sm-muted">Nenhuma divergência registrada para este empréstimo.</p> : <ol className="admin-list">
          {reconciliacoes.map((item: { id: string; categoria: string; resumo: string; detalhes: string; estado: string; criado_por: string; criado_em: string; resolvido_por?: string | null; resolvido_em?: string | null; resolucao?: string | null }) => <li key={item.id}>
            <strong>{item.resumo}</strong> <span className={item.estado === 'aberta' ? 'inline-status inline-status-warning' : 'inline-status'}>{item.estado === 'aberta' ? 'Aberta' : 'Resolvida'}</span>
            <p className="text-xs-muted">{item.categoria.replaceAll('_', ' ')} · Aberta por {item.criado_por} em {new Date(item.criado_em).toLocaleString('pt-BR')}</p>
            <p>{item.detalhes}</p>
            {item.resolucao && <p><strong>Resolução:</strong> {item.resolucao}<br /><span className="text-xs-muted">{item.resolvido_por} · {item.resolvido_em ? new Date(item.resolvido_em).toLocaleString('pt-BR') : 'data indisponível'}</span></p>}
            {canOperate && item.estado === 'aberta' && <form action={handleResolverReconciliacao} className="module-grid align-start">
              <input type="hidden" name="emprestimo_id" value={id} /><input type="hidden" name="reconciliacao_id" value={item.id} />
              <label className="profile-form-field"><span>Resolução (10 a 2.000 caracteres)</span><textarea className="profile-form-input" name="resolucao" minLength={10} maxLength={2000} rows={3} required /></label>
              <button type="submit" className="admin-btn admin-btn-secondary">Encerrar reconciliação</button>
            </form>}
          </li>)}
        </ol>}
      </section>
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
