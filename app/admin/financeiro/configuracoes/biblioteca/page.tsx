import { redirect } from 'next/navigation';
import { getBibliotecaFinanceiroConfig, getCentrosCusto, getPlanoContas, saveBibliotecaFinanceiroConfig } from '../../actions';

export const metadata = { title: 'Integração financeira da Biblioteca' };

async function save(formData: FormData) {
  'use server';
  await saveBibliotecaFinanceiroConfig(String(formData.get('conta_receita_id') ?? ''), String(formData.get('centro_custo_id') ?? '') || undefined);
  redirect('/admin/financeiro/configuracoes/biblioteca?salvo=1');
}

export default async function BibliotecaFinanceSettingsPage() {
  const [config, accounts, centers] = await Promise.all([
    getBibliotecaFinanceiroConfig(), getPlanoContas('ativo'), getCentrosCusto(true),
  ]);
  const revenueAccounts = accounts.filter((account) => account.tipo === 'receita');
  return (
    <div className="area-page">
      <div className="admin-page-header"><div><h1 className="admin-page-title">Integração financeira da Biblioteca</h1><p className="admin-page-subtitle">Classifique os recebimentos de multas no razão financeiro.</p></div></div>
      <section className="admin-card form-panel-centered-sm"><form action={save}>
        <div className="admin-form-group"><label htmlFor="conta_receita_id">Conta de receita *</label><select id="conta_receita_id" name="conta_receita_id" required defaultValue={config?.conta_receita_id ?? ''}><option value="" disabled>Selecione uma conta de receita</option>{revenueAccounts.map((account) => <option key={account.id} value={account.id}>{account.codigo} · {account.nome}</option>)}</select>{revenueAccounts.length === 0 && <p className="text-sm-muted">Cadastre uma conta de receita ativa no Plano de Contas.</p>}</div>
        <div className="admin-form-group"><label htmlFor="centro_custo_id">Centro de custo (opcional)</label><select id="centro_custo_id" name="centro_custo_id" defaultValue={config?.centro_custo_id ?? ''}><option value="">Nenhum</option>{centers.map((center) => <option key={center.id} value={center.id}>{center.nome}</option>)}</select></div>
        <p className="text-sm-muted">Salvar atualiza lançamentos anteriores de multas e define a classificação para os próximos recebimentos.</p>
        <div className="form-actions-row"><button type="submit" className="admin-btn admin-btn-primary">Salvar integração</button></div>
      </form></section>
    </div>
  );
}
