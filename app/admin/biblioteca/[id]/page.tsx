import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { getObraById, updateObra, toggleObraStatus, deleteExemplar, setBibliotecaOpacSettings } from '../actions';
import { Suspense } from 'react';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { getCatalogReferences } from '../cadastros/actions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { getSituacoesExemplares } from '../situacoes/actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = {
  title: 'Editar Obra - Admin GEEF',
};

type ObraExemplar = {
  id: string;
  codigo: string;
  localizacao?: string | null;
  origem?: string | null;
  fornecedor?: string | null;
  preco_aquisicao?: number | null;
  situacao: 'disponivel' | 'emprestado' | 'reservado' | 'danificado' | 'perdido' | string;
};

type ObraDetalhe = {
  id: string;
  titulo: string;
  autor?: string | null;
  editora?: string | null;
  isbn?: string | null;
  categoria?: string | null;
  sinopse?: string | null;
  capa_url?: string | null;
  publico?: string | null;
  ativo: boolean;
  livro_id?: string;
  catalogReferences?: {
    autor_principal_id?: string | null;
    editora_id?: string | null;
    assunto_principal_id?: string | null;
    tipo_material_id?: string | null;
    colecao_id?: string | null;
    idioma_id?: string | null;
    serie_id?: string | null;
    local_publicacao_id?: string | null;
    edicao?: string | null;
    ano_publicacao?: number | null;
    descricao_fisica?: string | null;
    classificacao?: string | null;
    numero_chamada?: string | null;
    opac_visivel?: boolean;
    destaque_opac?: boolean;
    catalogo_livro_autores?: Array<{ autor_id: string; ordem: number }> | null;
  } | null;
  exemplares?: ObraExemplar[] | null;
};

async function handleUpdate(id: string, formData: FormData) {
  'use server';

  try {
    const result = await updateObra(id, {
      titulo: (formData.get('titulo') as string) || undefined,
      autor_ids: formData.getAll('autor_ids').map(String),
      editora_id: (formData.get('editora_id') as string) || undefined,
      isbn: (formData.get('isbn') as string) || undefined,
      assunto_id: (formData.get('assunto_id') as string) || undefined,
      tipo_material_id: (formData.get('tipo_material_id') as string) || undefined,
      colecao_id: (formData.get('colecao_id') as string) || undefined,
      idioma_id: (formData.get('idioma_id') as string) || undefined,
      serie_id: (formData.get('serie_id') as string) || undefined,
      local_publicacao_id: (formData.get('local_publicacao_id') as string) || null,
      edicao: (formData.get('edicao') as string) || undefined,
      ano_publicacao: formData.get('ano_publicacao') ? Number(formData.get('ano_publicacao')) : null,
      descricao_fisica: (formData.get('descricao_fisica') as string) || undefined,
      classificacao: (formData.get('classificacao') as string) || '',
      numero_chamada: (formData.get('numero_chamada') as string) || '',
      sinopse: (formData.get('sinopse') as string) || undefined,
      capa_url: (formData.get('capa_url') as string) || undefined,
      publico: (formData.get('publico') as string) || undefined,
    });
    if (!result.success) throw new Error('A obra não foi salva.');
  } catch (error) {
    console.error('Erro ao atualizar obra:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'error', message: 'Não foi possível salvar a obra.' }));
    return;
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'success', message: 'Obra salva.' }));
}

async function handleToggleStatus(id: string, novoStatus: boolean) {
  'use server';

  try {
    const result = await toggleObraStatus(id, novoStatus);
    if (!result.success) throw new Error('O status não foi atualizado.');
  } catch (error) {
    console.error('Erro ao atualizar status:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'error', message: 'Não foi possível alterar o status.' }));
    return;
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'success', message: 'Status da obra atualizado.' }));
}

async function handleOpacSettings(id: string, formData: FormData) {
  'use server';
  const opacVisivel = formData.get('opac_visivel') === 'on';
  const destaqueOpac = formData.get('destaque_opac') === 'on';
  try {
    await setBibliotecaOpacSettings(id, opacVisivel, opacVisivel && destaqueOpac);
  } catch (error) {
    console.error('Erro ao atualizar exibição no OPAC:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'error', message: 'Não foi possível atualizar a exibição pública.' }));
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${id}`, { variant: 'success', message: 'Exibição pública atualizada.' }));
}

async function handleDeleteExemplar(obraId: string, exemplarId: string) {
  'use server';

  try {
    const result = await deleteExemplar(exemplarId);
    if (!result.success) throw new Error('O exemplar não foi removido.');
  } catch (error) {
    console.error('Erro ao deletar exemplar:', error);
    redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, { variant: 'error', message: 'Não foi possível remover o exemplar.' }));
    return;
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obraId}`, { variant: 'success', message: 'Exemplar removido.' }));
}

async function EditObraContent({ id }: { id: string }) {
  const obra = (await getObraById(id)) as ObraDetalhe | null;
  if (!obra) {
    notFound();
  }
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const [catalog, situacoes] = await Promise.all([getCatalogReferences(), getSituacoesExemplares({ includeInactive: true })]);
  const situationByCode = new Map(situacoes.map((situacao) => [situacao.codigo, situacao]));
  const selectedAuthors = obra.catalogReferences?.catalogo_livro_autores?.map((author) => author.autor_id) ?? [];

  const exemplares = obra.exemplares ?? [];
  const disponiveis = exemplares.filter((e) => {
    const situation = situationByCode.get(e.situacao);
    return situation ? situation.ativo && !situation.impede_emprestimo && !situation.controlado_circulacao : e.situacao === 'disponivel';
  }).length;
  const emprestados = exemplares.filter((e) => e.situacao === 'emprestado').length;
  const reservados = exemplares.filter((e) => e.situacao === 'reservado').length;

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{canOperate ? 'Editar Obra' : 'Detalhes da obra'}</h1>
          <p className="admin-page-subtitle">{obra.titulo}</p>
        </div>
        {canOperate && <form action={handleToggleStatus.bind(null, id, !obra.ativo)} className="inline-form">
          <button
            type="submit"
            className={`admin-btn ${obra.ativo ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
          >
            {obra.ativo ? '✓ Ativo' : '○ Inativo'}
          </button>
        </form>}
        {canOperate && <>
          <Link href={`/admin/biblioteca/${id}/identificadores`} className="profile-form-btn profile-form-btn-secondary">Identificadores bibliográficos</Link>
          <Link href={`/admin/biblioteca/${id}/marcadores`} className="profile-form-btn profile-form-btn-secondary">Marcadores</Link>
          <Link href={`/admin/biblioteca/${id}/campos`} className="profile-form-btn profile-form-btn-secondary">Campos personalizados</Link>
        </>}
      </div>

      {/* Info Box */}
      <div className="admin-card panel-accent-card">
        <div className="area-panel-grid grid-auto-220">
          <div>
            <p className="text-xs-muted">Total</p>
            <p className="text-sm-500">{exemplares.length}</p>
          </div>
          <div>
            <p className="text-xs-muted">Disponíveis</p>
            <p className="text-sm-500 text-success">{disponiveis}</p>
          </div>
          <div>
            <p className="text-xs-muted">Emprestados</p>
            <p className="text-sm-500 text-warning">{emprestados}</p>
          </div>
          <div>
            <p className="text-xs-muted">Reservados</p>
            <p className="text-sm-500 text-primary">{reservados}</p>
          </div>
        </div>
      </div>

      {/* Form */}
      {canOperate ? <div className="admin-card form-panel-centered">
        <h2 className="form-card-title">Informações da Obra</h2>

        <form action={handleUpdate.bind(null, id)}>
          <div className="admin-form-group">
            <label>Título *</label>
            <input
              type="text"
              name="titulo"
              defaultValue={obra.titulo}
              required
            />
          </div>

          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group">
              <label>Autores</label>
              <select name="autor_ids" multiple defaultValue={selectedAuthors} className="profile-form-input" aria-label="Autores da obra">
                {catalog.autores.filter((autor) => autor.ativo || selectedAuthors.includes(autor.id)).map((autor) => <option key={autor.id} value={autor.id}>{autor.nome}{autor.ativo ? '' : ' (inativo)'}</option>)}
              </select>
            </div>
            <div className="admin-form-group">
              <label>Editora</label>
              <select name="editora_id" defaultValue={obra.catalogReferences?.editora_id ?? ''} className="profile-form-input"><option value="">— Sem editora —</option>{catalog.editoras.filter((editora) => editora.ativo || editora.id === obra.catalogReferences?.editora_id).map((editora) => <option key={editora.id} value={editora.id}>{editora.nome}{editora.ativo ? '' : ' (inativa)'}</option>)}</select>
            </div>
          </div>

          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group"><label>Edição</label><input type="text" name="edicao" maxLength={80} defaultValue={obra.catalogReferences?.edicao ?? ''} /></div>
            <div className="admin-form-group"><label>Ano de publicação</label><input type="number" name="ano_publicacao" min={1000} max={2200} defaultValue={obra.catalogReferences?.ano_publicacao ?? ''} /></div>
            <div className="admin-form-group"><label>Descrição física</label><input type="text" name="descricao_fisica" maxLength={240} placeholder="Ex.: 240 páginas; 21 cm" defaultValue={obra.catalogReferences?.descricao_fisica ?? ''} /></div>
          </div>
          <div className="admin-form-group"><label>Local de publicação</label><select name="local_publicacao_id" defaultValue={obra.catalogReferences?.local_publicacao_id ?? ''} className="profile-form-input form-control-full"><option value="">— Não informado —</option>{catalog.locais_publicacao.filter((place) => place.ativo || place.id === obra.catalogReferences?.local_publicacao_id).map((place) => <option key={place.id} value={place.id}>{place.nome}{place.ativo ? '' : ' (inativo)'}</option>)}</select><Link href="/admin/biblioteca/cadastros">Manter locais de publicação</Link></div>
          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group"><label>Classificação</label><input type="text" name="classificacao" maxLength={80} defaultValue={obra.catalogReferences?.classificacao ?? ''} placeholder="Ex.: 133.9" /></div>
            <div className="admin-form-group"><label>Número de chamada</label><input type="text" name="numero_chamada" maxLength={120} defaultValue={obra.catalogReferences?.numero_chamada ?? ''} placeholder="Ex.: K18 e.2" /></div>
          </div>

          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group"><label>Tipo de material</label><select name="tipo_material_id" defaultValue={obra.catalogReferences?.tipo_material_id ?? ''} className="profile-form-input form-control-full"><option value="">— Selecione —</option>{catalog.tipos_materiais.filter((type) => type.ativo || type.id === obra.catalogReferences?.tipo_material_id).map((type) => <option key={type.id} value={type.id}>{type.nome}{type.ativo ? '' : ' (inativo)'}</option>)}</select></div>
            <div className="admin-form-group"><label>Coleção</label><select name="colecao_id" defaultValue={obra.catalogReferences?.colecao_id ?? ''} className="profile-form-input form-control-full"><option value="">— Sem coleção —</option>{catalog.colecoes.filter((collection) => collection.ativo || collection.id === obra.catalogReferences?.colecao_id).map((collection) => <option key={collection.id} value={collection.id}>{collection.nome}{collection.ativo ? '' : ' (inativa)'}</option>)}</select></div>
          </div>
          <div className="admin-form-group"><label>Idioma da obra</label><select name="idioma_id" defaultValue={obra.catalogReferences?.idioma_id ?? ''} className="profile-form-input form-control-full"><option value="">— Não informado —</option>{catalog.idiomas.filter((idioma) => idioma.ativo || idioma.id === obra.catalogReferences?.idioma_id).map((idioma) => <option key={idioma.id} value={idioma.id}>{idioma.nome}{idioma.ativo ? '' : ' (inativo)'}</option>)}</select><Link href="/admin/biblioteca/cadastros">Manter idiomas do catálogo</Link></div>
          <div className="admin-form-group"><label>Série</label><select name="serie_id" defaultValue={obra.catalogReferences?.serie_id ?? ''} className="profile-form-input form-control-full"><option value="">— Sem série —</option>{catalog.series.filter((serie) => serie.ativo || serie.id === obra.catalogReferences?.serie_id).map((serie) => <option key={serie.id} value={serie.id}>{serie.nome}{serie.ativo ? '' : ' (inativa)'}</option>)}</select><Link href="/admin/biblioteca/cadastros">Manter séries do catálogo</Link></div>

          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group">
              <label>ISBN</label>
              <input type="text" name="isbn" defaultValue={obra.isbn || ''} />
            </div>
            <div className="admin-form-group">
              <label>Categoria</label>
              <Link href={`/admin/biblioteca/${id}/assuntos`} className="profile-form-btn profile-form-btn-secondary">Gerenciar múltiplos assuntos</Link>
              <select
                name="assunto_id"
                defaultValue={obra.catalogReferences?.assunto_principal_id ?? ''}
                className="profile-form-input form-control-full"
              >
                <option value="">— Selecione —</option>
                {catalog.assuntos.filter((assunto) => assunto.ativo || assunto.id === obra.catalogReferences?.assunto_principal_id).map((assunto) => <option key={assunto.id} value={assunto.id}>{assunto.nome}{assunto.ativo ? '' : ' (inativo)'}</option>)}
              </select>
            </div>
          </div>

          <div className="admin-form-group">
            <label>Público Alvo</label>
            <select
              name="publico"
              defaultValue={obra.publico || 'adulto'}
              className="profile-form-input form-control-full"
            >
              <option value="adulto">Adulto</option>
              <option value="jovem">Jovem</option>
              <option value="infantil">Infantil</option>
            </select>
          </div>

          <div className="admin-form-group">
            <label>Sinopse</label>
            <textarea
              name="sinopse"
              rows={4}
              defaultValue={obra.sinopse || ''}
              className="profile-input form-control-full"
            />
          </div>

          <div className="admin-form-group">
            <label>URL da Capa</label>
            <input
              type="url"
              name="capa_url"
              defaultValue={obra.capa_url || ''}
            />
            <p className="text-sm-muted">O OPAC exibe capas hospedadas em Google Books, Open Library, no bucket público do Supabase ou em /brand.</p>
          </div>

          <div className="form-actions-row">
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Salvar
            </button>
            <Link href="/admin/biblioteca" className="admin-btn admin-btn-secondary">
              ❌ Cancelar
            </Link>
          </div>
        </form>
      </div> : <section className="admin-card form-panel-centered">
        <h2 className="form-card-title">Informações da obra</h2>
        <dl className="area-panel-grid grid-auto-220">
          <div><dt className="text-xs-muted">Título</dt><dd>{obra.titulo}</dd></div>
          <div><dt className="text-xs-muted">Autor</dt><dd>{obra.autor || '—'}</dd></div>
          <div><dt className="text-xs-muted">Editora</dt><dd>{obra.editora || '—'}</dd></div>
          <div><dt className="text-xs-muted">ISBN</dt><dd>{obra.isbn || '—'}</dd></div>
          <div><dt className="text-xs-muted">Categoria</dt><dd>{obra.categoria || '—'}</dd></div>
          <div><dt className="text-xs-muted">Público</dt><dd>{obra.publico || '—'}</dd></div>
        </dl>
        {obra.sinopse && <p>{obra.sinopse}</p>}
      </section>}

      <section className="admin-card form-panel-centered" aria-labelledby="opac-settings-title">
        <h2 id="opac-settings-title" className="form-card-title">Exibição pública</h2>
        <p className="text-sm-muted">Controla a presença desta obra no catálogo público e na página inicial. O estado administrativo da obra e os exemplares permanecem separados.</p>
        {canOperate ? (
          <form action={handleOpacSettings.bind(null, id)} className="admin-form">
            <label className="admin-form-group">
              <span><input type="checkbox" name="opac_visivel" defaultChecked={obra.catalogReferences?.opac_visivel ?? true} /> Exibir no catálogo público (OPAC)</span>
            </label>
            <label className="admin-form-group">
              <span><input type="checkbox" name="destaque_opac" defaultChecked={obra.catalogReferences?.destaque_opac ?? false} /> Destacar na página inicial</span>
            </label>
            <p className="text-sm-muted">Uma obra em destaque precisa estar visível no OPAC.</p>
            <button type="submit" className="admin-btn admin-btn-primary">Salvar exibição pública</button>
          </form>
        ) : (
          <dl className="area-panel-grid grid-auto-220">
            <div><dt className="text-xs-muted">Catálogo público</dt><dd>{obra.catalogReferences?.opac_visivel === false ? 'Oculta' : 'Visível'}</dd></div>
            <div><dt className="text-xs-muted">Página inicial</dt><dd>{obra.catalogReferences?.destaque_opac ? 'Em destaque' : 'Sem destaque'}</dd></div>
          </dl>
        )}
      </section>

      {/* Exemplares */}
      <div className="admin-card">
        <div className="area-top-line">
          <h2 className="form-card-title">
            📚 Exemplares ({obra.exemplares?.length || 0})
          </h2>
          {canOperate && <Link href={`/admin/biblioteca/${id}/novo-exemplar`} className="admin-btn admin-btn-small">
            ➕ Novo Exemplar
          </Link>}
        </div>

        {exemplares.length > 0 ? (
          <div className="atendimento-list">
            {exemplares.map((exemplar) => (
              <div
                key={exemplar.id}
                className="profile-panel admin-exemplar-row"
              >
                <div>
                  <p className="text-xs-muted mt-035">Código</p>
                  <p className="text-sm-500">{exemplar.codigo}</p>
                </div>
                <div>
                  <p className="text-xs-muted mt-035">Localização</p>
                  <p className="text-sm-muted">{exemplar.localizacao || '—'}</p>
                </div>
                <div>
                  <p className="text-xs-muted mt-035">Origem</p>
                  <p className="text-sm-muted">{exemplar.origem || '—'}</p>
                </div>
                {(exemplar.fornecedor || exemplar.preco_aquisicao !== null && exemplar.preco_aquisicao !== undefined) && <div>
                  <p className="text-xs-muted mt-035">Aquisição</p>
                  <p className="text-sm-muted">{exemplar.fornecedor || 'Fornecedor não informado'}{exemplar.preco_aquisicao !== null && exemplar.preco_aquisicao !== undefined ? ` · R$ ${Number(exemplar.preco_aquisicao).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}</p>
                </div>}
                <div>
                  <p className="text-xs-muted mt-035">Situação</p>
                  <span className={`inline-status ${
                    situationByCode.get(exemplar.situacao)?.impede_emprestimo && !situationByCode.get(exemplar.situacao)?.controlado_circulacao
                      ? 'inline-status-danger'
                      : exemplar.situacao === 'disponivel'
                      ? 'inline-status-success'
                      : exemplar.situacao === 'emprestado'
                        ? 'inline-status-warning'
                        : exemplar.situacao === 'reservado'
                          ? 'inline-status-primary'
                          : exemplar.situacao === 'danificado'
                            ? 'inline-status-danger'
                            : 'inline-status-neutral'
                  }`}>
                    {situationByCode.get(exemplar.situacao)?.nome ?? exemplar.situacao}
                  </span>
                </div>
                {canOperate && <div className="form-actions-row mt-075">
                  <Link href={`/admin/biblioteca/${id}/exemplar/${exemplar.id}`} className="admin-btn admin-btn-small">
                    ✏️
                  </Link>
                  <form action={handleDeleteExemplar.bind(null, id, exemplar.id)} className="inline-form">
                    <ConfirmSubmitButton className="admin-btn admin-btn-danger admin-btn-small" message="Tem certeza que deseja deletar este exemplar?">
                      ✕
                    </ConfirmSubmitButton>
                  </form>
                </div>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted">Nenhum exemplar cadastrado.</p>
        )}
      </div>
    </div>
  );
}

type ObraParams = {
  id: string;
};

export default async function EditObraPage({ params }: { params: Promise<ObraParams> }) {
  const resolvedParams = await params;
  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <EditObraContent id={resolvedParams.id} />
    </Suspense>
  );
}
