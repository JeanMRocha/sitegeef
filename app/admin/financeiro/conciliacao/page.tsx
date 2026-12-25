import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { centsToReais } from '@/lib/financeiro/banking/reconciliation';
import {
  conciliarItemExtrato,
  getConciliacaoDashboard,
  ignorarItemExtrato,
  sincronizarContaStone,
} from './actions';

export const metadata = {
  title: 'Conta Stone & Conciliação - Financeiro GEEF',
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

async function handleSync() {
  'use server';
  const result = await sincronizarContaStone();
  redirect(
    buildFlashNoticeUrl('/admin/financeiro/conciliacao', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleReconcile(formData: FormData) {
  'use server';
  const extratoId = String(formData.get('extrato_id') ?? '');
  const movimentoId = String(formData.get('movimento_id') ?? '');
  const result = await conciliarItemExtrato(extratoId, movimentoId);
  redirect(
    buildFlashNoticeUrl('/admin/financeiro/conciliacao', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

async function handleIgnore(formData: FormData) {
  'use server';
  const extratoId = String(formData.get('extrato_id') ?? '');
  const result = await ignorarItemExtrato(extratoId);
  redirect(
    buildFlashNoticeUrl('/admin/financeiro/conciliacao', {
      variant: result.success ? 'success' : 'error',
      message: result.message,
    }),
  );
}

export default async function ConciliacaoStonePage() {
  const { mode, providerConfigured, account, entries, summary, ledgerBalanceReais } =
    await getConciliacaoDashboard();

  const bankAvailable = centsToReais(summary.bankAvailableCents);
  const bankBlocked = Number(account?.ultimo_saldo_bloqueado ?? 0);
  const difference = centsToReais(summary.differenceCents);

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Financeiro • Stone</span>
          <h1 className="admin-page-title">Conta Stone &amp; Conciliação</h1>
          <p className="admin-page-subtitle">
            Modo ativo: <strong>{mode === 'mock' ? 'Sandbox / Mock local' : 'Stone OpenBank (produção)'}</strong>
            {account?.ultimo_saldo_sincronizado_em
              ? ` • Última sincronização: ${new Date(account.ultimo_saldo_sincronizado_em).toLocaleString('pt-BR')}`
              : ' • Nenhuma sincronização registrada ainda.'}
          </p>
        </div>
        <div className="module-grid align-start">
          <form action={handleSync}>
            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              disabled={!providerConfigured}
            >
              Sincronizar saldo e extrato Stone
            </button>
          </form>
          <Link href="/admin/financeiro" className="admin-btn admin-btn-secondary">
            Voltar ao Financeiro
          </Link>
        </div>
      </div>

      {!providerConfigured && (
        <div className="inline-status inline-status-warning">
          Provedor Stone OpenBank ainda não configurado. Defina as variáveis de ambiente de produção antes de sincronizar.
        </div>
      )}

      <section className="area-section">
        <div className="stat-grid">
          <div className="stat-card">
            <span>Saldo Stone disponível</span>
            <strong className="text-primary">{formatCurrency(bankAvailable)}</strong>
            <div className="text-sm-muted">Bloqueado: {formatCurrency(bankBlocked)}</div>
          </div>
          <div className="stat-card">
            <span>Saldo razão GEEF</span>
            <strong className={ledgerBalanceReais >= 0 ? 'text-success' : 'text-danger'}>
              {formatCurrency(ledgerBalanceReais)}
            </strong>
            <div className="text-sm-muted">Base: últimos 250 lançamentos</div>
          </div>
          <div className="stat-card">
            <span>Diferença (Banco − Razão)</span>
            <strong className={difference === 0 ? 'text-success' : 'text-danger'}>
              {formatCurrency(difference)}
            </strong>
            <div className="text-sm-muted">
              {summary.isBalanced ? 'Conciliado integralmente' : 'Requer conferência'}
            </div>
          </div>
          <div className="stat-card">
            <span>Itens pendentes</span>
            <strong>{summary.pendingEntriesCount}</strong>
            <div className="text-sm-muted">
              Créd.: {formatCurrency(centsToReais(summary.pendingCreditsCents))} • Déb.:{' '}
              {formatCurrency(centsToReais(summary.pendingDebitsCents))}
            </div>
          </div>
        </div>
      </section>

      <section className="area-section">
        <div className="admin-card">
          <div className="atendimento-section-header">
            <h2>Extrato bancário sincronizado</h2>
            <span className="text-sm-muted">{entries.length} registro(s)</span>
          </div>

          {entries.length === 0 ? (
            <div className="area-empty">
              <p className="mb-0">
                Nenhum item de extrato sincronizado. Clique em &ldquo;Sincronizar saldo e extrato Stone&rdquo; para importar o saldo e os lançamentos.
              </p>
            </div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Descrição / Referência</th>
                    <th>Tipo</th>
                    <th>Valor</th>
                    <th>Status</th>
                    <th>Ações / Conciliação</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="text-sm-muted">
                        {new Date(entry.data_transacao).toLocaleString('pt-BR')}
                      </td>
                      <td>
                        <strong>{entry.descricao}</strong>
                        <div className="text-sm-muted">
                          {entry.txid ? `txid: ${entry.txid}` : `ID: ${entry.transacao_externa_id}`}
                          {entry.contraparte_nome ? ` • ${entry.contraparte_nome}` : ''}
                        </div>
                      </td>
                      <td>
                        <span
                          className={
                            entry.tipo === 'credito'
                              ? 'inline-status inline-status-success'
                              : 'inline-status inline-status-danger'
                          }
                        >
                          {entry.tipo === 'credito' ? 'Crédito' : 'Débito'}
                        </span>
                      </td>
                      <td className={entry.tipo === 'credito' ? 'text-success' : 'text-danger'}>
                        <strong>{formatCurrency(entry.valor)}</strong>
                      </td>
                      <td>
                        <span
                          className={
                            entry.status_conciliacao === 'conciliado'
                              ? 'inline-status inline-status-success'
                              : entry.status_conciliacao === 'ignorado'
                                ? 'inline-status'
                                : 'inline-status inline-status-warning'
                          }
                        >
                          {entry.status_conciliacao}
                        </span>
                      </td>
                      <td>
                        {entry.status_conciliacao === 'pendente' ? (
                          <div className="module-grid align-start">
                            {entry.candidates.length > 0 ? (
                              <form action={handleReconcile} className="module-grid align-start">
                                <input type="hidden" name="extrato_id" value={entry.id} />
                                <select name="movimento_id" required defaultValue={entry.candidates[0].movimentoId}>
                                  {entry.candidates.map((cand) => (
                                    <option key={cand.movimentoId} value={cand.movimentoId}>
                                      [{cand.confidence}] {cand.descricao} ({formatCurrency(cand.valor)})
                                    </option>
                                  ))}
                                </select>
                                <button type="submit" className="profile-form-btn profile-form-btn-primary">
                                  Conciliar
                                </button>
                              </form>
                            ) : (
                              <span className="text-sm-muted">Sem lançamento compatível</span>
                            )}
                            <form action={handleIgnore}>
                              <input type="hidden" name="extrato_id" value={entry.id} />
                              <button type="submit" className="admin-btn admin-btn-secondary">
                                Ignorar
                              </button>
                            </form>
                          </div>
                        ) : (
                          <span className="text-sm-muted">
                            {entry.status_conciliacao === 'conciliado' ? 'Vinculado ao razão' : 'Ignorado'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
