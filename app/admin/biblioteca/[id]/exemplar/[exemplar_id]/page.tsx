import { redirect } from 'next/navigation';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getExemplarById, updateExemplar } from '../../../actions';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getCatalogReferences } from '../../../cadastros/actions';
import { getSituacoesExemplares } from '../../../situacoes/actions';

export const metadata = {
  title: 'Editar Exemplar - Admin GEEF',
};

type ExemplarEmprestimoAtivo = {
  pessoas?: {
    nome?: string | null;
  } | null;
  data_retirada: string;
  prazo_devolucao: string;
};

type ExemplarDetalhe = {
  id: string;
  codigo: string;
  localizacao?: string | null;
  localizacao_id?: string | null;
  conservacao?: string | null;
  origem?: string | null;
  situacao?: string | null;
  fornecedor?: string | null;
  fornecedor_id?: string | null;
  numero_pedido?: string | null;
  data_pedido?: string | null;
  data_recebimento?: string | null;
  numero_fatura?: string | null;
  data_fatura?: string | null;
  preco_aquisicao?: number | string | null;
  obra?: {
    titulo?: string | null;
  } | null;
  emprestimo_ativo?: ExemplarEmprestimoAtivo[] | null;
};

async function handleUpdate(obraId: string, exemplarId: string, formData: FormData) {
  'use server';

  try {
    const result = await updateExemplar(exemplarId, {
      localizacao_id: (formData.get('localizacao_id') as string) || '',
      conservacao: (formData.get('conservacao') as string) || undefined,
      origem: (formData.get('origem') as string) || undefined,
      situacao: (formData.get('situacao') as string) || undefined,
      fornecedor_id: (formData.get('fornecedor_id') as string) || '',
      numero_pedido: (formData.get('numero_pedido') as string) || '',
      data_pedido: (formData.get('data_pedido') as string) || '',
      data_recebimento: (formData.get('data_recebimento') as string) || '',
      numero_fatura: (formData.get('numero_fatura') as string) || '',
      data_fatura: (formData.get('data_fatura') as string) || '',
      preco_aquisicao: (formData.get('preco_aquisicao') as string) || '',
    });
    if (!result.success) throw new Error('O exemplar não foi salvo.');
  } catch (error) {
    console.error('Erro ao atualizar exemplar:', error);
    redirect(
      buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, {
        variant: 'error',
        message: 'Não foi possível salvar o exemplar.',
      }),
    );
    return;
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, { variant: 'success', message: 'Exemplar salvo.' }));
}

async function EditExemplarContent({
  params,
}: {
  params: { id: string; exemplar_id: string };
}) {
  const exemplar = (await getExemplarById(params.exemplar_id)) as ExemplarDetalhe | null;
  if (!exemplar) {
    notFound();
  }
  const [catalog, situacoesTodas] = await Promise.all([
    getCatalogReferences(), getSituacoesExemplares({ includeInactive: true }),
  ]);
  const situacoes = [...situacoesTodas.filter((situacao) => situacao.ativo && !situacao.controlado_circulacao), ...situacoesTodas.filter((situacao) => !situacao.ativo && situacao.codigo === exemplar.situacao)];
  const situacaoAtual = situacoesTodas.find((situacao) => situacao.codigo === exemplar.situacao);
  if (situacaoAtual?.controlado_circulacao && !situacoes.some((situacao) => situacao.codigo === situacaoAtual.codigo)) situacoes.push(situacaoAtual);
  const conservacoes = ['excelente', 'bom', 'regular', 'danificado'];
  const origens = ['acervo', 'compra', 'doacao'];

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Editar Exemplar</h1>
          <p className="admin-page-subtitle">{exemplar.obra?.titulo}</p>
        </div>
      </div>

      {/* Info Box */}
      {exemplar.emprestimo_ativo && exemplar.emprestimo_ativo.length > 0 && (
        <div className="admin-card panel-accent-card content-surface-note-danger mb-2">
          <p className="text-sm-muted">
            <strong>Em empréstimo para:</strong> {exemplar.emprestimo_ativo[0].pessoas?.nome}
          </p>
          <p className="text-sm-muted">
            <strong>Data de retirada:</strong> {new Date(exemplar.emprestimo_ativo[0].data_retirada + 'T00:00:00').toLocaleDateString('pt-BR')}
          </p>
          <p className="text-sm-muted">
            <strong>Prazo de devolução:</strong> {new Date(exemplar.emprestimo_ativo[0].prazo_devolucao + 'T00:00:00').toLocaleDateString('pt-BR')}
          </p>
        </div>
      )}

      {/* Form */}
      <div className="admin-card form-panel-centered-sm">
        <form action={handleUpdate.bind(null, params.id, params.exemplar_id)}>
          <div className="admin-form-group">
            <label>Código</label>
            <input
              type="text"
              value={exemplar.codigo}
              disabled
              className="profile-input form-control-full"
            />
          </div>

          <div className="admin-form-group">
            <label>Localização</label>
            <select name="localizacao_id" defaultValue={exemplar.localizacao_id ?? ''} className="profile-form-input form-control-full"><option value="">— Sem localização —</option>{catalog.localizacoes.filter((location) => location.ativo || location.id === exemplar.localizacao_id).map((location) => <option key={location.id} value={location.id}>{location.nome}{location.ativo ? '' : ' (inativa)'}</option>)}</select>
          </div>

          <div className="admin-form-group">
            <label>Conservação</label>
            <select
              name="conservacao"
              defaultValue={exemplar.conservacao || ''}
              className="profile-form-input form-control-full"
            >
              <option value="">— Selecione —</option>
              {conservacoes.map((cons) => (
                <option key={cons} value={cons}>
                  {cons.charAt(0).toUpperCase() + cons.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-form-group">
            <label>Origem</label>
            <select
              name="origem"
              defaultValue={exemplar.origem || 'acervo'}
              className="profile-form-input form-control-full"
            >
              {origens.map((orig) => (
                <option key={orig} value={orig}>
                  {orig.charAt(0).toUpperCase() + orig.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-form-group">
            <label>Situação</label>
            <select
              name="situacao"
              defaultValue={exemplar.situacao || 'disponivel'}
              disabled={!situacaoAtual?.ativo || situacaoAtual.controlado_circulacao}
              className="profile-form-input form-control-full"
            >
              {situacoes.map((sit) => (
                <option key={sit.codigo} value={sit.codigo}>
                  {sit.nome}{sit.ativo ? '' : ' (inativa)'}{sit.controlado_circulacao ? ' (controlada pela circulação)' : ''}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="admin-form-group" style={{ border: '1px solid var(--color-border, #d1d5db)', borderRadius: '0.75rem', padding: '1rem' }}>
            <legend>Dados da aquisição (opcionais)</legend>
            <div className="grid-auto-300">
              <label>Fornecedor<select className="profile-form-input" name="fornecedor_id" defaultValue={exemplar.fornecedor_id ?? ''}><option value="">— Não informado —</option>{catalog.fornecedores.filter((supplier) => supplier.ativo || supplier.id === exemplar.fornecedor_id).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.nome}{supplier.ativo ? '' : ' (inativo)'}</option>)}</select></label>
              <label>Número do pedido<input className="profile-form-input" name="numero_pedido" maxLength={80} defaultValue={exemplar.numero_pedido ?? ''} /></label>
              <label>Data do pedido<input className="profile-form-input" type="date" name="data_pedido" defaultValue={exemplar.data_pedido ?? ''} /></label>
              <label>Data de recebimento<input className="profile-form-input" type="date" name="data_recebimento" defaultValue={exemplar.data_recebimento ?? ''} /></label>
              <label>Número da fatura<input className="profile-form-input" name="numero_fatura" maxLength={100} defaultValue={exemplar.numero_fatura ?? ''} /></label>
              <label>Data da fatura<input className="profile-form-input" type="date" name="data_fatura" defaultValue={exemplar.data_fatura ?? ''} /></label>
              <label>Valor de aquisição (R$)<input className="profile-form-input" type="number" name="preco_aquisicao" min="0" max="9999999999.99" step="0.01" defaultValue={exemplar.preco_aquisicao ?? ''} /></label>
            </div>
          </fieldset>

          <div className="form-actions-row">
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Salvar
            </button>
            <Link href={`/admin/biblioteca/${params.id}`} className="admin-btn admin-btn-secondary">
              ❌ Cancelar
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default async function EditExemplarPage({
  params,
}: {
  params: Promise<{ id: string; exemplar_id: string }>;
}) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <EditExemplarContent params={resolvedParams} />
    </Suspense>
  );
}

