import { unstable_rethrow } from 'next/navigation';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createMovimento, getPlanoContas, getCentrosCusto } from '../../actions';
import { getPessoas } from '../../../pessoas/actions';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { LgpdFormNotice } from '@/components/lgpd/lgpd-form-notice';

export const metadata = {
  title: 'Novo Lançamento - Admin GEEF',
};

type PlanoItem = {
  id: string;
  codigo?: string | null;
  nome?: string | null;
};

type CentroItem = {
  id: string;
  nome?: string | null;
};

type PessoaItem = {
  id: string;
  nome?: string | null;
};

async function handleSubmit(formData: FormData) {
  'use server';

  try {
    const movimento = await createMovimento({
      tipo: formData.get('tipo') as string,
      conta_id: formData.get('conta_id') as string,
      categoria: formData.get('categoria') as string,
      descricao: formData.get('descricao') as string,
      valor: parseFloat(formData.get('valor') as string),
      data: formData.get('data') as string,
      centro_custo_id: (formData.get('centro_custo_id') as string) || undefined,
      pessoa_id: (formData.get('pessoa_id') as string) || undefined,
      comprovante_url: (formData.get('comprovante_url') as string) || undefined,
    });

    redirect(buildFlashNoticeUrl(`/admin/financeiro/lancamentos/${movimento.id}`, { variant: 'success', message: 'Lançamento criado.' }));
  } catch (error) {
    unstable_rethrow(error);
    console.error('Erro ao criar lançamento:', error);
    redirect(buildFlashNoticeUrl('/admin/financeiro/lancamentos', { variant: 'error', message: 'Não foi possível criar o lançamento.' }));
    return;
  }
}

async function NovoLancamentoPage() {
  const contas = (await getPlanoContas('ativo')) as PlanoItem[];
  const centros = (await getCentrosCusto(true)) as CentroItem[];
  const { pessoas } = await getPessoas();
  const people = pessoas as PessoaItem[];
  const hoje = new Date().toISOString().split('T')[0];

  return (
    <div className="area-page">
      <section className="area-hero">
        <div className="area-hero-top">
          <div>
            <p className="area-subtitle">Movimento financeiro</p>
            <h1 className="area-hero-title">Novo Lançamento</h1>
          </div>
        </div>
        <p className="area-subtitle">Registre uma entrada ou saída financeira.</p>
      </section>

      <section className="area-section">
        <div className="table-surface form-panel-centered">
          <LgpdFormNotice
            title="Lançamento financeiro"
            text="Os dados enviados ao checkout interno e à cobrança serão usados só para o registro financeiro e comprovação."
          />
          <form action={handleSubmit}>
            <div className="module-grid">
              <label className="profile-form-field">
                <span>Tipo *</span>
                <select name="tipo" required className="profile-form-input">
                  <option value="">— Selecione —</option>
                  <option value="entrada">Entrada</option>
                  <option value="saida">Saída</option>
                </select>
              </label>
              <label className="profile-form-field">
                <span>Data *</span>
                <input type="date" name="data" defaultValue={hoje} required className="profile-form-input" />
              </label>
              <label className="profile-form-field form-field-full">
                <span>Descrição *</span>
                <input type="text" name="descricao" placeholder="Ex: Doação de Ana Silva" required className="profile-form-input" />
              </label>
              <label className="profile-form-field">
                <span>Conta contábil *</span>
                <select name="conta_id" required className="profile-form-input">
                  <option value="">— Selecione —</option>
                  {contas.map((c) => (
                    <option key={c.id} value={c.id}>{c.codigo} - {c.nome}</option>
                  ))}
                </select>
              </label>
              <label className="profile-form-field">
                <span>Valor (R$) *</span>
                <input type="number" name="valor" placeholder="0.00" step="0.01" min="0" required className="profile-form-input" />
              </label>
              <label className="profile-form-field">
                <span>Centro de custo</span>
                <select name="centro_custo_id" className="profile-form-input">
                  <option value="">— Nenhum —</option>
                  {centros.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </label>
              <label className="profile-form-field">
                <span>Pessoa</span>
                <select name="pessoa_id" className="profile-form-input">
                  <option value="">— Nenhuma —</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>{p.nome}</option>
                  ))}
                </select>
              </label>
              <label className="profile-form-field">
                <span>Categoria *</span>
                <input type="text" name="categoria" placeholder="Ex: Doação, Pagamento, Venda" required className="profile-form-input" />
              </label>
              <label className="profile-form-field form-field-full">
                <span>URL do comprovante</span>
                <input type="url" name="comprovante_url" placeholder="https://..." className="profile-form-input" />
              </label>
            </div>

            <div className="form-actions-row">
              <button type="submit" className="profile-form-btn profile-form-btn-primary">Registrar Lançamento</button>
              <Link href="/admin/financeiro/lancamentos" className="profile-form-btn profile-form-btn-secondary">Cancelar</Link>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}

export default NovoLancamentoPage;
