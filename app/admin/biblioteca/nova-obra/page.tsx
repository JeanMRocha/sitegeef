import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createObra } from '../actions';
import { getCatalogReferences } from '../cadastros/actions';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

export const metadata = {
  title: 'Nova Obra - Admin GEEF',
};

async function handleSubmit(formData: FormData) {
  'use server';

  let obra: Awaited<ReturnType<typeof createObra>>;
  try {
    const created = await createObra({
      titulo: formData.get('titulo') as string,
      autor_ids: formData.getAll('autor_ids').map(String),
      editora_id: (formData.get('editora_id') as string) || undefined,
      isbn: (formData.get('isbn') as string) || undefined,
      assunto_id: (formData.get('assunto_id') as string) || undefined,
      tipo_material_id: (formData.get('tipo_material_id') as string) || undefined,
      colecao_id: (formData.get('colecao_id') as string) || undefined,
      idioma_id: (formData.get('idioma_id') as string) || undefined,
      serie_id: (formData.get('serie_id') as string) || undefined,
      local_publicacao_id: (formData.get('local_publicacao_id') as string) || undefined,
      edicao: (formData.get('edicao') as string) || undefined,
      ano_publicacao: formData.get('ano_publicacao') ? Number(formData.get('ano_publicacao')) : undefined,
      descricao_fisica: (formData.get('descricao_fisica') as string) || undefined,
      classificacao: (formData.get('classificacao') as string) || undefined,
      numero_chamada: (formData.get('numero_chamada') as string) || undefined,
      sinopse: (formData.get('sinopse') as string) || undefined,
      capa_url: (formData.get('capa_url') as string) || undefined,
      publico: (formData.get('publico') as string) || 'adulto',
    });
    if (!created) throw new Error('Não foi possível criar a obra.');
    obra = created;
  } catch (error) {
    console.error('Erro ao criar obra:', error);
    redirect(buildFlashNoticeUrl('/admin/biblioteca', { variant: 'error', message: 'Não foi possível criar a obra.' }));
    return;
  }
  redirect(buildFlashNoticeUrl(`/admin/biblioteca/${obra.id}`, { variant: 'success', message: 'Obra criada.' }));
}

export default async function NovaObraPage() {
  const catalog = await getCatalogReferences();

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Nova Obra</h1>
          <p className="admin-page-subtitle">Adicione um novo livro ao acervo</p>
        </div>
      </div>

      {/* Form */}
      <div className="admin-card" style={{ maxWidth: '700px', margin: '0 auto' }}>
        <form action={handleSubmit}>
          <div className="admin-form-group">
            <label>Título *</label>
            <input
              type="text"
              name="titulo"
              placeholder="Ex: O Evangelho Segundo o Espiritismo"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div className="admin-form-group">
              <label>Autores</label>
              <select name="autor_ids" multiple className="profile-form-input" aria-label="Autores da obra">
                {catalog.autores.filter((autor) => autor.ativo).map((autor) => <option key={autor.id} value={autor.id}>{autor.nome}</option>)}
              </select>
              <Link href="/admin/biblioteca/cadastros">Manter cadastros do catálogo</Link>
            </div>
            <div className="admin-form-group">
              <label>Editora</label>
              <select name="editora_id" className="profile-form-input"><option value="">— Selecione —</option>{catalog.editoras.filter((editora) => editora.ativo).map((editora) => <option key={editora.id} value={editora.id}>{editora.nome}</option>)}</select>
            </div>
          </div>

          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group"><label>Edição</label><input type="text" name="edicao" maxLength={80} /></div>
            <div className="admin-form-group"><label>Ano de publicação</label><input type="number" name="ano_publicacao" min={1000} max={2200} /></div>
            <div className="admin-form-group"><label>Descrição física</label><input type="text" name="descricao_fisica" maxLength={240} placeholder="Ex.: 240 páginas; 21 cm" /></div>
          </div>
          <div className="admin-form-group"><label>Local de publicação</label><select name="local_publicacao_id" className="profile-form-input"><option value="">— Não informado —</option>{catalog.locais_publicacao.filter((place) => place.ativo).map((place) => <option key={place.id} value={place.id}>{place.nome}</option>)}</select><Link href="/admin/biblioteca/cadastros">Manter locais de publicação</Link></div>
          <div className="grid-auto-300 mb-1-5">
            <div className="admin-form-group"><label>Classificação</label><input type="text" name="classificacao" maxLength={80} placeholder="Ex.: 133.9" /></div>
            <div className="admin-form-group"><label>Número de chamada</label><input type="text" name="numero_chamada" maxLength={120} placeholder="Ex.: K18 e.2" /></div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div className="admin-form-group"><label>Tipo de material</label><select name="tipo_material_id" className="profile-form-input"><option value="">— Selecione —</option>{catalog.tipos_materiais.filter((type) => type.ativo).map((type) => <option key={type.id} value={type.id}>{type.nome}</option>)}</select></div>
            <div className="admin-form-group"><label>Coleção</label><select name="colecao_id" className="profile-form-input"><option value="">— Sem coleção —</option>{catalog.colecoes.filter((collection) => collection.ativo).map((collection) => <option key={collection.id} value={collection.id}>{collection.nome}</option>)}</select></div>
          </div>

          <div className="admin-form-group"><label>Idioma da obra</label><select name="idioma_id" className="profile-form-input"><option value="">— Não informado —</option>{catalog.idiomas.filter((idioma) => idioma.ativo).map((idioma) => <option key={idioma.id} value={idioma.id}>{idioma.nome}</option>)}</select><Link href="/admin/biblioteca/cadastros">Manter idiomas do catálogo</Link></div>
          <div className="admin-form-group"><label>Série</label><select name="serie_id" className="profile-form-input"><option value="">— Sem série —</option>{catalog.series.filter((serie) => serie.ativo).map((serie) => <option key={serie.id} value={serie.id}>{serie.nome}</option>)}</select><Link href="/admin/biblioteca/cadastros">Manter séries do catálogo</Link></div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div className="admin-form-group">
              <label>ISBN</label>
              <input type="text" name="isbn" placeholder="978-..." />
            </div>
            <div className="admin-form-group">
              <label>Categoria</label>
              <select
                name="assunto_id"
                style={{
                  padding: '0.65rem 0.85rem',
                  border: '1px solid var(--admin-border)',
                  borderRadius: '0.6rem',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.95rem',
                  color: 'var(--text)',
                }}
              >
                <option value="">— Selecione —</option>
                {catalog.assuntos.filter((assunto) => assunto.ativo).map((assunto) => <option key={assunto.id} value={assunto.id}>{assunto.nome}</option>)}
              </select>
            </div>
          </div>

          <div className="admin-form-group">
            <label>Público Alvo</label>
            <select
              name="publico"
              defaultValue="adulto"
              style={{
                padding: '0.65rem 0.85rem',
                border: '1px solid var(--admin-border)',
                borderRadius: '0.6rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.95rem',
                color: 'var(--text)',
              }}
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
              placeholder="Descrição do livro..."
              style={{
                padding: '0.65rem 0.85rem',
                border: '1px solid var(--admin-border)',
                borderRadius: '0.6rem',
                fontFamily: 'var(--font-body)',
                fontSize: '0.95rem',
                color: 'var(--text)',
                resize: 'vertical',
              }}
            />
          </div>

          <div className="admin-form-group">
            <label>URL da Capa</label>
            <input
              type="url"
              name="capa_url"
              placeholder="https://..."
            />
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }}>
            <button type="submit" className="admin-btn admin-btn-primary">
              ✅ Criar Obra
            </button>
            <Link href="/admin/biblioteca" className="admin-btn admin-btn-secondary">
              ❌ Cancelar
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
