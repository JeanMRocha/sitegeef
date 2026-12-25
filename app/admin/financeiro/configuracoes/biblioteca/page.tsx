import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getBibliotecaFinanceiroConfig, getCentrosCusto, getPlanoContas, saveBibliotecaAcquisitionFinanceConfig, saveBibliotecaFinanceiroConfig } from '../../actions';
import { FinanceSettingsTabs } from '../configuracoes-tabs';
import { BibliotecaConfigTabs } from '../../../biblioteca/regras/biblioteca-config-tabs';

export const metadata = { title: 'Integração financeira da Biblioteca' };

async function save(formData: FormData) {
  'use server';
  await saveBibliotecaFinanceiroConfig(String(formData.get('conta_receita_id') ?? ''), String(formData.get('centro_custo_id') ?? '') || undefined);
  redirect('/admin/financeiro/configuracoes/biblioteca?salvo=1');
}

async function saveAcquisition(formData: FormData) {
  'use server';
  await saveBibliotecaAcquisitionFinanceConfig(String(formData.get('conta_despesa_aquisicao_id') ?? ''), String(formData.get('centro_custo_aquisicao_id') ?? '') || undefined);
  redirect('/admin/financeiro/configuracoes/biblioteca?aquisicao=salva');
}

export default async function BibliotecaFinanceSettingsPage() {
  const [config, accounts, centers] = await Promise.all([
    getBibliotecaFinanceiroConfig(), getPlanoContas('ativo'), getCentrosCusto(true),
  ]);
  const revenueAccounts = accounts.filter((account) => account.tipo === 'receita');
  const expenseAccounts = accounts.filter((account) => account.tipo === 'despesa');
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Integração financeira da Biblioteca</h1><p className="admin-page-subtitle">Classifique os recebimentos de multas no razão financeiro.</p></div></div>
      <FinanceSettingsTabs active="biblioteca" />
      <section className="admin-card" aria-label="Estado das configurações da Biblioteca">
        <h2>Estado da configuração</h2>
        <ul>
          <li>Receita de multas: {config?.conta_receita_id ? 'configurada' : 'aguardando conta de receita oficial'}.</li>
          <li>Despesa de aquisições: {config?.conta_despesa_aquisicao_id ? 'configurada' : 'aguardando conta de despesa oficial'}.</li>
        </ul>
        <p className="text-sm-muted">Somente usuários com acesso ao Financeiro podem definir ou alterar esses valores. Sem conta configurada, os lançamentos correspondentes permanecem bloqueados.</p>
      </section>
      <p className="text-sm-muted">O administrador com permissão Financeiro define as classificações institucionais abaixo. As configurações ficam separadas por finalidade e podem ser complementadas nesta tela.</p>
      <BibliotecaConfigTabs tabs={[
        { id: 'multas', label: 'Multas' },
        { id: 'aquisicoes', label: 'Aquisições' },
      ]} />
      <section id="multas" role="tabpanel" aria-labelledby="biblioteca-tab-multas" tabIndex={0} className="admin-card form-panel-centered-sm biblioteca-config-panel"><form action={save}>
        <div className="admin-form-group"><label htmlFor="conta_receita_id">Conta de receita *</label><select id="conta_receita_id" name="conta_receita_id" required defaultValue={config?.conta_receita_id ?? ''}><option value="" disabled>Selecione uma conta de receita</option>{revenueAccounts.map((account) => <option key={account.id} value={account.id}>{account.codigo} · {account.nome}</option>)}</select>{revenueAccounts.length === 0 && <p className="text-sm-muted">Cadastre uma conta de receita ativa no Plano de Contas.</p>}</div>
        <div className="admin-form-group"><label htmlFor="centro_custo_id">Centro de custo (opcional)</label><select id="centro_custo_id" name="centro_custo_id" defaultValue={config?.centro_custo_id ?? ''}><option value="">Nenhum</option>{centers.map((center) => <option key={center.id} value={center.id}>{center.nome}</option>)}</select></div>
        <p className="text-sm-muted">Salvar atualiza lançamentos anteriores de multas e define a classificação para os próximos recebimentos.</p>
        <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-primary">Salvar integração</button></div>
      </form></section>
      <section id="aquisicoes" role="tabpanel" aria-labelledby="biblioteca-tab-aquisicoes" tabIndex={0} className="area-section biblioteca-config-panel" hidden><h2>Pagamentos de aquisições</h2><p className="text-sm-muted">Pagamentos são registrados pelo Financeiro e lançados como despesa vinculada ao pedido da Biblioteca. O valor não pode ultrapassar o total aprovado e aceita parcelas.</p>
        <p className="text-sm-muted">O empenho pode ser ativado configurando um orçamento por período na área <Link href="/admin/financeiro/orcamentos-biblioteca">Orçamentos de aquisições</Link>. Sem orçamento aplicável, nenhuma regra financeira de limite é presumida.</p>
        <div className="admin-card form-panel-centered-sm"><form action={saveAcquisition}>
          <div className="admin-form-group"><label htmlFor="conta_despesa_aquisicao_id">Conta de despesa *</label><select id="conta_despesa_aquisicao_id" name="conta_despesa_aquisicao_id" required defaultValue={config?.conta_despesa_aquisicao_id ?? ''}><option value="" disabled>Selecione uma conta de despesa</option>{expenseAccounts.map((account) => <option key={account.id} value={account.id}>{account.codigo} · {account.nome}</option>)}</select>{expenseAccounts.length === 0 && <p className="text-sm-muted">Cadastre uma conta de despesa ativa no Plano de Contas.</p>}</div>
          <div className="admin-form-group"><label htmlFor="centro_custo_aquisicao_id">Centro de custo (opcional)</label><select id="centro_custo_aquisicao_id" name="centro_custo_aquisicao_id" defaultValue={config?.centro_custo_aquisicao_id ?? ''}><option value="">Nenhum</option>{centers.map((center) => <option key={center.id} value={center.id}>{center.nome}</option>)}</select></div>
          <p className="text-sm-muted">A alteração de classificação também atualiza pagamentos anteriores vinculados à aquisição.</p>
          <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-primary">Salvar classificação de aquisições</button></div>
        </form></div>
      </section>
    </div>
  );
}
