'use client';

import { useState } from 'react';

type Preview = { total: number; novos: number; existentes: number; obras_nao_localizadas: number[] };

export function ImportarExemplaresForm() {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(acao: 'prever' | 'importar') {
    if (!arquivo) return;
    setBusy(true); setMensagem('');
    try {
      const form = new FormData(); form.set('arquivo', arquivo); form.set('acao', acao);
      const response = await fetch('/api/admin/biblioteca/exemplares/importar', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Falha ao importar exemplares.');
      if (acao === 'prever') {
        setPreview(result);
        setMensagem(result.obras_nao_localizadas.length ? `Obras não encontradas nas linhas: ${result.obras_nao_localizadas.join(', ')}. Cadastre as obras e valide novamente.` : 'Prévia pronta. Códigos já cadastrados serão ignorados.');
      } else { setPreview(null); setMensagem(`Importação concluída: ${result.result.created} exemplares adicionados; ${result.result.skipped_existing} códigos já existiam e foram ignorados.`); }
    } catch (error) { setMensagem(error instanceof Error ? error.message : 'Falha ao importar exemplares.'); }
    finally { setBusy(false); }
  }

  return <section className="table-surface area-section">
    <h2>Importar exemplares CSV</h2>
    <p>Use o CSV exportado de exemplares com cabeçalho: codigo_exemplar, obra_id, titulo, autor, isbn, situacao, conservacao, localizacao, origem. Fornecedor, pedido, datas, fatura e preço são opcionais. Até 500 exemplares e 2 MB. O ID de obra é ignorado; a obra é localizada por ISBN ou por título e autor.</p>
    <p>São aceitas situações disponível, danificado e perdido. Empréstimos e reservas precisam ser reconstituídos pelos fluxos de circulação para manter os vínculos corretos.</p>
    <label className="profile-form-field"><span>Arquivo CSV</span><input type="file" accept=".csv,text/csv" onChange={(event) => { setArquivo(event.target.files?.[0] ?? null); setPreview(null); }} /></label>
    <div className="admin-page-header">
      <button type="button" disabled={!arquivo || busy} className="profile-form-btn profile-form-btn-secondary" onClick={() => submit('prever')}>{busy ? 'Processando…' : 'Validar e mostrar prévia'}</button>
      <button type="button" disabled={!arquivo || !preview || busy || preview.novos === 0 || preview.obras_nao_localizadas.length > 0} className="profile-form-btn profile-form-btn-primary" onClick={() => submit('importar')}>Importar exemplares novos</button>
    </div>
    {preview && <p role="status">{preview.total} linhas válidas: {preview.novos} novas e {preview.existentes} códigos já cadastrados.</p>}
    {mensagem && <p role="status">{mensagem}</p>}
  </section>;
}
