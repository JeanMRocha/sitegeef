import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { createBibliotecaAssociacao, getBibliotecaTiposAssociacao, getPessoasElegiveisBiblioteca } from '../../actions';

export const metadata = { title: 'Nova associação da Biblioteca - Admin GEEF' };

export default async function NovaAssociacaoBibliotecaPage({
  searchParams,
}: {
  searchParams: Promise<{ pessoa?: string }>;
}) {
  const { pessoa = '' } = await searchParams;
  const [pessoas, tipos] = await Promise.all([
    getPessoasElegiveisBiblioteca(pessoa),
    getBibliotecaTiposAssociacao(),
  ]);

  async function handleSubmit(formData: FormData) {
    'use server';
    const result = await createBibliotecaAssociacao(formData);
    redirect(buildFlashNoticeUrl('/admin/biblioteca/associados', {
      variant: result.success ? 'success' : 'error',
      message: result.success ? 'Associação criada.' : 'Não foi possível criar a associação.',
    }));
  }

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div><span className="admin-dashboard-kicker">Biblioteca</span><h1 className="admin-page-title">Nova associação</h1></div>
        <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar</Link>
      </div>
      <section className="area-section">
        <div className="table-surface">
          <form method="get" className="admin-form">
            <label className="profile-form-field"><span>Filtrar pessoa ativa</span><input name="pessoa" defaultValue={pessoa} className="profile-form-input" placeholder="Nome" /></label>
            <button className="profile-form-btn profile-form-btn-secondary" type="submit">Buscar</button>
          </form>
          <form action={handleSubmit} className="admin-form">
            {pessoas.length === 0 ? <p className="text-sm-muted">Nenhuma pessoa ativa sem associação encontrada. Cadastre ou encerre uma associação existente antes de continuar.</p> : (
              <>
                <label className="profile-form-field"><span>Pessoa</span><select required name="pessoa_id" className="profile-form-input" defaultValue=""><option value="" disabled>Selecione uma pessoa</option>{pessoas.map((item: any) => <option key={item.id} value={item.id}>{item.nome}</option>)}</select></label>
                <label className="profile-form-field"><span>Tipo de associação (opcional)</span><select name="tipo_associacao_id" className="profile-form-input" defaultValue=""><option value="">Sem classificação</option>{tipos.map((item: { id: string; nome: string; vigencia_padrao_dias: number | null }) => <option key={item.id} value={item.id}>{item.nome}{item.vigencia_padrao_dias ? ` · ${item.vigencia_padrao_dias} dias` : ''}</option>)}</select></label>
                <label className="profile-form-field"><span>Início da associação</span><input type="date" name="inicio_em" className="profile-form-input" /></label>
                <label className="profile-form-field"><span>Fim previsto (opcional)</span><input type="date" name="fim_em" className="profile-form-input" /></label>
                <label className="profile-form-field"><span>Observações</span><textarea name="observacoes" rows={3} className="profile-form-input" /></label>
                <p className="text-sm-muted">Sem data final manual, o tipo define a vigência padrão quando configurada; sem prazo no tipo, a associação fica sem data final. A exigência desta associação para empréstimo é configurada nas regras da Biblioteca.</p>
                <button className="profile-form-btn profile-form-btn-primary" type="submit">Registrar associação</button>
              </>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
