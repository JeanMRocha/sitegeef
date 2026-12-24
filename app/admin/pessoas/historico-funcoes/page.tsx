import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export const metadata = {
  title: 'Histórico de Funções dos Tarefeiros - Admin GEEF',
};

type HistoricoRow = {
  id: string;
  operacao: string;
  habilitado_anterior: boolean | null;
  habilitado_novo: boolean | null;
  desde_novo: string | null;
  ate_novo: string | null;
  observacao: string | null;
  criado_em: string;
  pessoas?: { nome?: string | null } | Array<{ nome?: string | null }> | null;
  funcoes?: { nome?: string | null } | Array<{ nome?: string | null }> | null;
};

export default async function HistoricoFuncoesPage() {
  await requireModuleAccess('pode_pessoas', ['administrador', 'diretoria', 'secretaria']);
  const supabase = await createClient();

  const { data } = await supabase
    .from('tarefeiro_funcao_historico')
    .select(`
      id, operacao, habilitado_anterior, habilitado_novo, desde_novo, ate_novo, observacao, criado_em,
      pessoas(nome),
      funcoes(nome)
    `)
    .order('criado_em', { ascending: false })
    .limit(150);

  const rows = (data ?? []) as HistoricoRow[];

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Auditoria Imutável • Tarefeiros</span>
          <h1 className="admin-page-title">Histórico de Funções</h1>
          <p className="admin-page-subtitle">
            Registro automático de inclusões, alterações e desligamentos em funções (leitores, passistas, paginistas, oradores, dirigentes).
          </p>
        </div>
      </div>

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          {rows.length === 0 ? (
            <div className="area-empty">
              <p>Nenhuma alteração de função registrada ainda.</p>
            </div>
          ) : (
            <div className="table-surface">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Data/Hora</th>
                    <th>Tarefeiro</th>
                    <th>Função</th>
                    <th>Operação</th>
                    <th>Situação</th>
                    <th>Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const person = Array.isArray(row.pessoas) ? row.pessoas[0] : row.pessoas;
                    const func = Array.isArray(row.funcoes) ? row.funcoes[0] : row.funcoes;
                    return (
                      <tr key={row.id}>
                        <td className="text-sm-muted">
                          {new Date(row.criado_em).toLocaleString('pt-BR')}
                        </td>
                        <td><strong>{person?.nome ?? '—'}</strong></td>
                        <td>{func?.nome ?? '—'}</td>
                        <td><span className="inline-status">{row.operacao}</span></td>
                        <td className="text-sm-muted">
                          {row.habilitado_novo === true ? 'Habilitado' : row.habilitado_novo === false ? 'Inativo' : 'Removido'}
                        </td>
                        <td className="text-sm-muted">{row.observacao || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
