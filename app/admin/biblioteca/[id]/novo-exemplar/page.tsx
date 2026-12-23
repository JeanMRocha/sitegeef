import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createExemplar, getObraById } from '../../actions';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { notFound } from 'next/navigation';
import { getCatalogReferences } from '../../cadastros/actions';

export const metadata = {
  title: 'Novo Exemplar - Admin GEEF',
};

type ObraParams = {
  id: string;
};

async function handleSubmit(obraId: string, formData: FormData) {
  'use server';

  try {
    const exemplar = await createExemplar({
      obra_id: obraId,
      codigo: formData.get('codigo') as string,
      conservacao: (formData.get('conservacao') as string) || undefined,
      localizacao_id: (formData.get('localizacao_id') as string) || undefined,
      origem: (formData.get('origem') as string) || undefined,
      fornecedor_id: (formData.get('fornecedor_id') as string) || undefined,
      numero_pedido: (formData.get('numero_pedido') as string) || undefined,
      data_pedido: (formData.get('data_pedido') as string) || undefined,
      data_recebimento: (formData.get('data_recebimento') as string) || undefined,
      numero_fatura: (formData.get('numero_fatura') as string) || undefined,
      data_fatura: (formData.get('data_fatura') as string) || undefined,
      preco_aquisicao: (formData.get('preco_aquisicao') as string) || undefined,
    });
    if (!exemplar) throw new Error('O exemplar não foi salvo.');
  } catch (error) {
    console.error('Erro ao criar exemplar:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, { variant: 'error', message: 'Não foi possível adicionar o exemplar.' }));
    return;
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, { variant: 'success', message: 'Exemplar adicionado.' }));
}

export default async function NovoExemplarPage({ params }: { params: Promise<ObraParams> }) {
  const resolvedParams = await params;
  const obra = await getObraById(resolvedParams.id);
  const catalog = await getCatalogReferences();
  if (!obra) {
    notFound();
  }

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Novo Exemplar</h1>
          <p className="admin-page-subtitle">{obra.titulo}</p>
        </div>
        <div className="module-grid">
          <Link href={`/admin/biblioteca/${resolvedParams.id}/novo-exemplar/lote`} className="profile-form-btn profile-form-btn-secondary">Gerar códigos em lote</Link>
          <Link href="/admin/biblioteca/cadastros/padroes-codigo" className="profile-form-btn profile-form-btn-secondary">Padrões de código</Link>
        </div>
      </div>

      {/* Form */}
      <div className="admin-card form-panel-centered-sm">
        <form action={handleSubmit.bind(null, resolvedParams.id)}>
          <div className="admin-form-group">
            <label>Código do Exemplar *</label>
            <input
              type="text"
              name="codigo"
              placeholder="Ex: GEEF-001, BIBL-2024-001"
              required
            />
          </div>

          <div className="admin-form-group">
            <label>Localização</label>
            <select name="localizacao_id" className="profile-form-input form-control-full"><option value="">— Sem localização —</option>{catalog.localizacoes.filter((location) => location.ativo).map((location) => <option key={location.id} value={location.id}>{location.nome}</option>)}</select>
          </div>

          <div className="admin-form-group">
            <label>Conservação</label>
            <select
              name="conservacao"
              className="profile-form-input form-control-full"
            >
              <option value="">— Selecione —</option>
              <option value="excelente">Excelente</option>
              <option value="bom">Bom</option>
              <option value="regular">Regular</option>
              <option value="danificado">Danificado</option>
            </select>
          </div>

          <div className="admin-form-group">
            <label>Origem</label>
            <select
              name="origem"
              defaultValue="acervo"
              className="profile-form-input form-control-full"
            >
              <option value="acervo">Acervo Institucional</option>
              <option value="compra">Compra</option>
              <option value="doacao">Doação</option>
            </select>
          </div>

          <fieldset className="admin-form-group" style={{ border: '1px solid var(--color-border, #d1d5db)', borderRadius: '0.75rem', padding: '1rem' }}>
            <legend>Dados da aquisição (opcionais)</legend>
            <div className="grid-auto-300">
              <label>Fornecedor<select className="profile-form-input" name="fornecedor_id"><option value="">— Não informado —</option>{catalog.fornecedores.filter((supplier) => supplier.ativo).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.nome}</option>)}</select></label>
              <label>Número do pedido<input className="profile-form-input" name="numero_pedido" maxLength={80} /></label>
              <label>Data do pedido<input className="profile-form-input" type="date" name="data_pedido" /></label>
              <label>Data de recebimento<input className="profile-form-input" type="date" name="data_recebimento" /></label>
              <label>Número da fatura<input className="profile-form-input" name="numero_fatura" maxLength={100} /></label>
              <label>Data da fatura<input className="profile-form-input" type="date" name="data_fatura" /></label>
              <label>Valor de aquisição (R$)<input className="profile-form-input" type="number" name="preco_aquisicao" min="0" max="9999999999.99" step="0.01" /></label>
            </div>
          </fieldset>

          <div className="form-actions-row">
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Adicionar Exemplar
            </button>
            <Link href={`/admin/biblioteca/${resolvedParams.id}`} className="admin-btn admin-btn-secondary">
              ❌ Cancelar
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
