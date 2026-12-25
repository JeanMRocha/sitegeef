import Link from 'next/link';
import { addBibliotecaDataFechada, getBibliotecaConfiguracoes, getBibliotecaDatasFechadas, getBibliotecaRegrasCirculacao, getBibliotecaTiposAssociacao, removeBibliotecaDataFechada, removeBibliotecaRegraCirculacao, saveBibliotecaConfiguracoes, saveBibliotecaRegraCirculacao } from '../actions';
import { getCatalogReferences } from '../cadastros/actions';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { BibliotecaConfigTabs } from './biblioteca-config-tabs';

export const metadata = { title: 'Regras de empréstimo - Biblioteca GEEF' };

function numberField(formData: FormData, name: string) {
  const value = formData.get(name);
  return value === null || value === '' ? Number.NaN : Number(value);
}

async function saveCirculation(formData: FormData) {
  'use server';
  await saveBibliotecaConfiguracoes({
    prazo_padrao_dias: numberField(formData, 'prazo_padrao_dias'),
    max_renovacoes: numberField(formData, 'max_renovacoes'),
    limite_emprestimos_pessoa: numberField(formData, 'limite_emprestimos_pessoa'),
    exige_associacao_ativa: formData.get('exige_associacao_ativa') === 'on',
  });
}

async function saveFines(formData: FormData) {
  'use server';
  await saveBibliotecaConfiguracoes({
    multa_atraso_dia: numberField(formData, 'multa_atraso_dia'),
    multa_atraso_maxima: numberField(formData, 'multa_atraso_maxima'),
    multa_carencia_dias: numberField(formData, 'multa_carencia_dias'),
  });
}

async function saveReminders(formData: FormData) {
  'use server';
  await saveBibliotecaConfiguracoes({
    lembretes_email_ativos: formData.get('lembretes_email_ativos') === 'on',
    lembrete_emprestimo_dias_antecedencia: numberField(formData, 'lembrete_emprestimo_dias_antecedencia'),
    lembrete_associacao_dias_antecedencia: numberField(formData, 'lembrete_associacao_dias_antecedencia'),
  });
}

async function addClosure(formData: FormData) {
  'use server';
  await addBibliotecaDataFechada(String(formData.get('data') ?? ''), String(formData.get('motivo') ?? ''));
}

async function saveSpecificRule(formData: FormData) {
  'use server';
  await saveBibliotecaRegraCirculacao(formData);
}

export default async function BibliotecaRegrasPage() {
  const [settings, closedDates, rules, associationTypes, references, canOperate] = await Promise.all([
    getBibliotecaConfiguracoes(), getBibliotecaDatasFechadas(), getBibliotecaRegrasCirculacao(),
    getBibliotecaTiposAssociacao(), getCatalogReferences(),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Regras de empréstimo</h1>
          <p className="admin-page-subtitle">Configure os prazos e a elegibilidade da Biblioteca.</p>
          {!canOperate && <p className="text-sm-muted">Consulta somente. Alterações exigem permissão de operação da Biblioteca.</p>}
        </div>
      </div>
      <BibliotecaConfigTabs tabs={[
        { id: 'circulacao', label: 'Circulação' },
        { id: 'multas', label: 'Multas' },
        { id: 'lembretes', label: 'Lembretes' },
        { id: 'regras-especificas', label: 'Regras por associação e acervo' },
        { id: 'fechamentos', label: 'Calendário de fechamentos' },
      ]} />
      <nav aria-label="Outras configurações da Biblioteca" className="admin-page-actions">
        <Link className="profile-form-btn profile-form-btn-secondary" href="/admin/biblioteca/associados/tipos">Tipos de associação</Link>
        <Link className="profile-form-btn profile-form-btn-secondary" href="/admin/financeiro/configuracoes/biblioteca">Financeiro</Link>
      </nav>
      <section id="circulacao" role="tabpanel" aria-labelledby="biblioteca-tab-circulacao" tabIndex={0} className="admin-card form-panel-centered-sm biblioteca-config-panel">
        <form action={saveCirculation}>
          <fieldset disabled={!canOperate}>
          <h2>Circulação</h2>
          <div className="admin-form-group">
            <label htmlFor="prazo_padrao_dias">Prazo padrão (dias)</label>
            <input id="prazo_padrao_dias" name="prazo_padrao_dias" type="number" min="1" max="365" required defaultValue={settings.prazo_padrao_dias} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="max_renovacoes">Renovações permitidas</label>
            <input id="max_renovacoes" name="max_renovacoes" type="number" min="0" max="20" required defaultValue={settings.max_renovacoes} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="limite_emprestimos_pessoa">Limite de empréstimos simultâneos por pessoa (0 = sem limite)</label>
            <input id="limite_emprestimos_pessoa" name="limite_emprestimos_pessoa" type="number" min="0" max="100" required defaultValue={settings.limite_emprestimos_pessoa ?? 0} />
          </div>
          <label className="admin-form-group">
            <input name="exige_associacao_ativa" type="checkbox" defaultChecked={settings.exige_associacao_ativa} />
            Exigir associação ativa à Biblioteca para novos empréstimos e renovações
          </label>
          <p className="text-sm-muted">Padrões iniciais: prazo de 14 dias, uma renovação, sem teto de empréstimos simultâneos e associação não obrigatória. Confirme os valores com a instituição antes de aplicar sua política definitiva.</p>
          <div className="form-actions-row">
            {canOperate && <button type="submit" className="admin-btn admin-btn-primary">Salvar circulação</button>}
            <Link href="/admin/biblioteca" className="admin-btn admin-btn-secondary">Voltar à Biblioteca</Link>
          </div>
          </fieldset>
        </form>
      </section>
      <section id="multas" role="tabpanel" aria-labelledby="biblioteca-tab-multas" tabIndex={0} className="admin-card form-panel-centered-sm biblioteca-config-panel" hidden>
        <form action={saveFines}>
          <fieldset disabled={!canOperate}>
          <h2>Multas</h2>
          <div className="admin-form-group">
            <label htmlFor="multa_atraso_dia">Multa por dia de atraso (R$)</label>
            <input id="multa_atraso_dia" name="multa_atraso_dia" type="number" min="0" step="0.01" required defaultValue={settings.multa_atraso_dia} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="multa_atraso_maxima">Multa máxima por empréstimo (R$; 0 = sem teto)</label>
            <input id="multa_atraso_maxima" name="multa_atraso_maxima" type="number" min="0" step="0.01" required defaultValue={settings.multa_atraso_maxima} />
          </div>
          <div className="admin-form-group">
            <label htmlFor="multa_carencia_dias">Dias de tolerância antes da multa (0 = sem tolerância)</label>
            <input id="multa_carencia_dias" name="multa_carencia_dias" type="number" min="0" max="365" required defaultValue={settings.multa_carencia_dias ?? 0} />
            <p className="text-sm-muted">O empréstimo continua atrasado desde o vencimento. A tolerância altera somente os dias cobrados na multa.</p>
          </div>
          <div className="form-actions-row">{canOperate && <button type="submit" className="admin-btn admin-btn-primary">Salvar multas</button>}</div>
          </fieldset>
        </form>
      </section>
      <section id="lembretes" role="tabpanel" aria-labelledby="biblioteca-tab-lembretes" tabIndex={0} className="admin-card form-panel-centered-sm biblioteca-config-panel" hidden>
        <form action={saveReminders}>
          <fieldset disabled={!canOperate}>
          <fieldset className="admin-form-group">
            <legend>Lembretes por e-mail</legend>
            <label>
              <input name="lembretes_email_ativos" type="checkbox" defaultChecked={settings.lembretes_email_ativos ?? false} />
              Ativar lembretes da Biblioteca
            </label>
            <p className="text-sm-muted">O envio respeita pessoas com e-mail válido e autorização de notificação. Também exige o dispatcher e o domínio de e-mail configurados.</p>
            <label htmlFor="lembrete_emprestimo_dias_antecedencia">Avisar sobre devolução até quantos dias antes (0 = no vencimento)</label>
            <input id="lembrete_emprestimo_dias_antecedencia" name="lembrete_emprestimo_dias_antecedencia" type="number" min="0" max="30" required defaultValue={settings.lembrete_emprestimo_dias_antecedencia ?? 3} />
            <label htmlFor="lembrete_associacao_dias_antecedencia">Avisar sobre vencimento da associação até quantos dias antes (0 = no vencimento)</label>
            <input id="lembrete_associacao_dias_antecedencia" name="lembrete_associacao_dias_antecedencia" type="number" min="0" max="90" required defaultValue={settings.lembrete_associacao_dias_antecedencia ?? 7} />
          </fieldset>
          <div className="form-actions-row">{canOperate && <button type="submit" className="admin-btn admin-btn-primary">Salvar lembretes</button>}</div>
          </fieldset>
        </form>
      </section>
      <section id="regras-especificas" role="tabpanel" aria-labelledby="biblioteca-tab-regras-especificas" tabIndex={0} className="area-section biblioteca-config-panel" hidden>
        <h2>Regras por associação e acervo</h2>
        <p className="text-sm-muted">As regras específicas substituem os padrões gerais. Quando mais de uma corresponder, vale primeiro a combinação com mais critérios; em empate, associação, material e coleção, nesta ordem.</p>
        {canOperate && <form action={saveSpecificRule} className="admin-card module-grid align-start">
          <label className="profile-form-field"><span>Tipo de associação</span><select name="tipo_associacao_id" defaultValue=""><option value="">Qualquer tipo</option>{associationTypes.map((type: { id: string; nome: string }) => <option key={type.id} value={type.id}>{type.nome}</option>)}</select></label>
          <label className="profile-form-field"><span>Tipo de material</span><select name="tipo_material_id" defaultValue=""><option value="">Qualquer material</option>{references.tipos_materiais.filter((item) => item.ativo).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</select></label>
          <label className="profile-form-field"><span>Coleção</span><select name="colecao_id" defaultValue=""><option value="">Qualquer coleção</option>{references.colecoes.filter((item) => item.ativo).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</select></label>
          <label className="profile-form-field"><span>Prazo (dias)</span><input type="number" name="prazo_dias" min="1" max="365" defaultValue="14" required /></label>
          <label className="profile-form-field"><span>Renovações</span><input type="number" name="max_renovacoes" min="0" max="20" defaultValue="1" required /></label>
          <label className="profile-form-field"><span>Empréstimos simultâneos (0 = sem limite)</span><input type="number" name="limite_emprestimos_pessoa" min="0" max="100" defaultValue="0" required /></label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar regra</button>
        </form>}
        <div className="table-surface">
          <table className="admin-table"><thead><tr><th>Escopo</th><th>Prazo</th><th>Renovações</th><th>Limite</th><th>Ação</th></tr></thead>
            <tbody>{rules.map((rule: { id: string; tipo_associacao_id: string | null; tipo_associacao_nome: string | null; tipo_material_id: string | null; tipo_material_nome: string | null; colecao_id: string | null; colecao_nome: string | null; prazo_dias: number; max_renovacoes: number; limite_emprestimos_pessoa: number }) => <tr key={rule.id}>
              <td>{[rule.tipo_associacao_nome, rule.tipo_material_nome, rule.colecao_nome].filter(Boolean).join(' · ')}</td><td>{rule.prazo_dias} dias</td><td>{rule.max_renovacoes}</td><td>{rule.limite_emprestimos_pessoa || 'Sem limite'}</td>
              <td>{canOperate && <div className="form-actions-row"><form action={saveSpecificRule} className="admin-form module-grid align-start"><input type="hidden" name="id" value={rule.id} /><input type="hidden" name="tipo_associacao_id" value={rule.tipo_associacao_id ?? ''} /><input type="hidden" name="tipo_material_id" value={rule.tipo_material_id ?? ''} /><input type="hidden" name="colecao_id" value={rule.colecao_id ?? ''} /><label className="profile-form-field"><span>Prazo</span><input type="number" name="prazo_dias" min="1" max="365" defaultValue={rule.prazo_dias} required /></label><label className="profile-form-field"><span>Renovações</span><input type="number" name="max_renovacoes" min="0" max="20" defaultValue={rule.max_renovacoes} required /></label><label className="profile-form-field"><span>Limite</span><input type="number" name="limite_emprestimos_pessoa" min="0" max="100" defaultValue={rule.limite_emprestimos_pessoa} required /></label><button type="submit" className="profile-form-btn profile-form-btn-secondary">Salvar</button></form><form action={async () => { 'use server'; await removeBibliotecaRegraCirculacao(rule.id); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">Remover</button></form></div>}</td>
            </tr>)}</tbody>
          </table>
          {rules.length === 0 && <p className="text-sm-muted">Nenhuma regra específica. Os padrões gerais da Biblioteca serão aplicados.</p>}
        </div>
      </section>
      <section id="fechamentos" role="tabpanel" aria-labelledby="biblioteca-tab-fechamentos" tabIndex={0} className="area-section biblioteca-config-panel" hidden>
        <h2>Calendário de fechamentos</h2>
        <p className="text-sm-muted">Registre datas em que a Biblioteca não recebe devoluções. Se um empréstimo vencer em uma data registrada, o prazo será prorrogado para o próximo dia sem fechamento. Fins de semana não são presumidos.</p>
        {canOperate && <form action={addClosure} className="admin-form module-grid align-start">
          <label className="profile-form-field"><span>Data</span><input type="date" name="data" min={today} required /></label>
          <label className="profile-form-field"><span>Motivo</span><input name="motivo" minLength={3} maxLength={200} required className="profile-form-input" /></label>
          <button type="submit" className="profile-form-btn profile-form-btn-primary">Adicionar fechamento</button>
        </form>}
        <div className="table-surface">
          <table className="admin-table">
            <thead><tr><th>Data</th><th>Motivo</th><th>Ação</th></tr></thead>
            <tbody>
              {closedDates.map((closure) => <tr key={closure.data}>
                <td>{new Date(`${closure.data}T12:00:00`).toLocaleDateString('pt-BR')}</td>
                <td>{closure.motivo}</td>
                <td>{canOperate && <form action={async () => { 'use server'; await removeBibliotecaDataFechada(closure.data); }}><button type="submit" className="profile-form-btn profile-form-btn-secondary">Remover</button></form>}</td>
              </tr>)}
            </tbody>
          </table>
          {closedDates.length === 0 && <p className="text-sm-muted">Nenhum fechamento futuro cadastrado.</p>}
        </div>
      </section>
    </div>
  );
}
