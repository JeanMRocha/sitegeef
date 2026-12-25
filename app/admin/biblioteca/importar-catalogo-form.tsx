'use client';

import { useState } from 'react';

type Preview = { total: number; novos: number; existentes: number };

export function ImportarCatalogoForm() {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(acao: 'prever' | 'importar') {
    if (!arquivo) return;
    setBusy(true); setMensagem('');
    try {
      const form = new FormData(); form.set('arquivo', arquivo); form.set('acao', acao);
      const response = await fetch('/api/admin/biblioteca/catalogo/importar', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Falha ao importar catálogo.');
      if (acao === 'prever') { setPreview(result); setMensagem('Prévia pronta. A importação adiciona somente obras novas.'); }
      else { setPreview(null); setMensagem(`Importação concluída: ${result.result.created} obras adicionadas; ${result.result.skipped_existing} já existiam e foram ignoradas.`); }
    } catch (error) { setMensagem(error instanceof Error ? error.message : 'Falha ao importar catálogo.'); }
    finally { setBusy(false); }
  }

  return <section className="table-surface area-section">
    <h2>Importar bibliografia CSV</h2>
    <p>Use o CSV de bibliografia exportado pelo GEEF; também são aceitos arquivos UTF-8 com os campos básicos titulo, autores, editora, isbn, assunto, sinopse e publico. Autores e papéis, identificadores alternativos, tipo de material, coleção, idioma, série, capas de fontes públicas permitidas e campos personalizados são preservados. Campos personalizados usam JSON na coluna campos_personalizados e os nomes precisam corresponder a campos ativos desta Biblioteca. O arquivo pode ter até 500 obras e 2 MB. IDs locais e códigos de exemplares são ignorados.</p>
    <label className="profile-form-field"><span>Arquivo CSV</span><input type="file" accept=".csv,text/csv" onChange={(event) => { setArquivo(event.target.files?.[0] ?? null); setPreview(null); }} /></label>
    <div className="admin-page-header">
      <button type="button" disabled={!arquivo || busy} className="profile-form-btn profile-form-btn-secondary" onClick={() => submit('prever')}>{busy ? 'Processando…' : 'Validar e mostrar prévia'}</button>
      <button type="button" disabled={!arquivo || !preview || busy || preview.novos === 0} className="profile-form-btn profile-form-btn-primary" onClick={() => submit('importar')}>Importar obras novas</button>
    </div>
    {preview && <p role="status">{preview.total} linhas válidas: {preview.novos} novas e {preview.existentes} já cadastradas.</p>}
    {mensagem && <p role="status">{mensagem}</p>}
  </section>;
}
