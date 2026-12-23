import { redirect } from 'next/navigation';
import { getCentrosCusto, getLivrariaFinanceiroConfig, getPlanoContas, saveLivrariaFinanceiroConfig } from '../../actions';
import { FinanceSettingsTabs } from '../configuracoes-tabs';

export const metadata = { title: 'Integração contábil da Livraria' };

async function save(formData: FormData) {
  'use server';
  await saveLivrariaFinanceiroConfig(String(formData.get('conta_receita_id') ?? ''), String(formData.get('centro_custo_id') ?? '') || undefined);
  redirect('/admin/financeiro/configuracoes/livraria?salvo=1');
}

export default async function LivrariaFinanceSettingsPage() {
  const [config, accounts, costCenters] = await Promise.all([
    getLivrariaFinanceiroConfig(), getPlanoContas('ativo'), getCentrosCusto(true),
  ]);
  const revenueAccounts = accounts.filter((account) => account.tipo === 'receita');
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Integração contábil da Livraria</h1><p className="admin-page-subtitle">Defina como as vendas recebidas entram no razão Financeiro.</p></div></div>
      <FinanceSettingsTabs active="livraria" />
      <section className="admin-card" aria-label="Estado da configuração da Livraria">
        <h2>Estado da configuração</h2>
        <p>Receita de vendas: {config?.conta_receita_id ? 'configurada' : 'aguardando conta de receita oficial'}.</p>
        <p className="text-sm-muted">Somente usuários com acesso ao Financeiro podem definir ou alterar esses valores. Até a conta ser configurada, a integração contábil das vendas fica bloqueada.</p>
      </section>
      <section className="admin-card form-panel-centered-sm">
        <form action={save}>
          <div className="admin-form-group">
            <label htmlFor="conta_receita_id">Conta de receita *</label>
            <select id="conta_receita_id" name="conta_receita_id" required defaultValue={config?.conta_receita_id ?? ''}>
              <option value="" disabled>Selecione uma conta de receita</option>
              {revenueAccounts.map((account) => <option key={account.id} value={account.id}>{account.codigo} · {account.nome}</option>)}
            </select>
            {revenueAccounts.length === 0 && <p className="text-sm-muted">Cadastre uma conta de receita ativa no Plano de Contas antes de configurar a integração.</p>}
          </div>
          <div className="admin-form-group">
            <label htmlFor="centro_custo_id">Centro de custo (opcional)</label>
            <select id="centro_custo_id" name="centro_custo_id" defaultValue={config?.centro_custo_id ?? ''}>
              <option value="">Nenhum</option>
              {costCenters.map((center) => <option key={center.id} value={center.id}>{center.nome}</option>)}
            </select>
          </div>
          <p className="text-sm-muted">Salvar aplica a classificação aos lançamentos anteriores originados na Livraria e define o mapeamento para os próximos recebimentos. A origem e o histórico da venda permanecem preservados.</p>
          <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-primary">Salvar integração</button></div>
        </form>
      </section>
    </div>
  );
}
