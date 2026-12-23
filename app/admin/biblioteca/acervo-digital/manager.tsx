'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

type Work = { livro_id: string; titulo: string };
type AssociationType = { id: string; nome: string; ativo: boolean };
type DigitalDocument = {
  id: string;
  livro_id: string;
  titulo: string;
  nome_arquivo: string;
  tamanho_bytes: number;
  visibilidade: 'interno' | 'publico' | 'associados';
  tipos_associacao: string[];
  publicado: boolean;
  ativo: boolean;
  criado_em: string;
  livro?: { titulo: string } | Array<{ titulo: string }> | null;
};

function DigitalDocumentRow({ document, types, canOperate, canVerify }: { document: DigitalDocument; types: AssociationType[]; canOperate: boolean; canVerify: boolean }) {
  const router = useRouter();
  const [visibility, setVisibility] = useState(document.visibilidade);
  const [associationTypes, setAssociationTypes] = useState(document.tipos_associacao);
  const [published, setPublished] = useState(document.publicado);
  const [active, setActive] = useState(document.ativo);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [integrityMessage, setIntegrityMessage] = useState('');
  const restoreInput = useRef<HTMLInputElement>(null);

  async function save() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/admin/biblioteca/acervo-digital/${document.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibilidade: visibility, publicado: published, ativo: active, tipos_associacao: associationTypes }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Falha ao salvar a publicação.');
      setMessage('Salvo.'); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Falha ao salvar a publicação.'); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(`Excluir permanentemente "${document.titulo}" e o arquivo armazenado?`)) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/admin/biblioteca/acervo-digital/${document.id}`, { method: 'DELETE' });
      const result = response.status === 204 ? null : await response.json();
      if (!response.ok) throw new Error(result?.error ?? 'Falha ao excluir o documento.');
      setMessage('Documento removido.'); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Falha ao excluir o documento.'); }
    finally { setBusy(false); }
  }

  async function verifyIntegrity() {
    setVerifying(true); setIntegrityMessage('');
    try {
      const response = await fetch(`/api/admin/biblioteca/acervo-digital/${document.id}/verificar-integridade`, { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Falha ao verificar o conteúdo.');
      setIntegrityMessage(result.hashMatches && result.sizeMatches
        ? `SHA-256 e tamanho conferem · ${result.sizeBytes} bytes`
        : `Divergência: SHA-256 ${result.hashMatches ? 'confere' : 'não confere'}; tamanho ${result.sizeMatches ? 'confere' : 'não confere'}.`);
    } catch (error) { setIntegrityMessage(error instanceof Error ? error.message : 'Falha ao verificar o conteúdo.'); }
    finally { setVerifying(false); }
  }

  async function restoreContent(file: File | undefined) {
    if (!file) return;
    if (!window.confirm(`Validar e restaurar uma cópia de "${document.titulo}"? O arquivo atual continuará armazenado para revisão.`)) {
      if (restoreInput.current) restoreInput.current.value = '';
      return;
    }
    setRestoring(true); setIntegrityMessage('');
    try {
      const form = new FormData();
      form.set('arquivo', file);
      const response = await fetch(`/api/admin/biblioteca/acervo-digital/${document.id}/restaurar-conteudo`, { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(result.error ?? 'Falha ao restaurar o conteúdo.');
      setIntegrityMessage(response.status === 202
        ? 'Conteúdo restaurado. A auditoria aguarda reconciliação.'
        : 'Conteúdo restaurado e verificado por SHA-256. O arquivo anterior foi mantido para revisão.');
      router.refresh();
    } catch (error) {
      setIntegrityMessage(error instanceof Error ? error.message : 'Falha ao restaurar o conteúdo.');
    } finally {
      setRestoring(false);
      if (restoreInput.current) restoreInput.current.value = '';
    }
  }

  return <tr>
    <td><strong>{document.titulo}</strong><br /><span className="text-sm-muted">{Array.isArray(document.livro) ? document.livro[0]?.titulo : document.livro?.titulo} · {document.nome_arquivo} · {(document.tamanho_bytes / 1024 / 1024).toFixed(1)} MB</span></td>
    <td>{new Date(document.criado_em).toLocaleDateString('pt-BR')}</td>
    <td>{canOperate ? <><select aria-label={`Visibilidade de ${document.titulo}`} className="profile-form-input" value={visibility} onChange={(event) => { const next = event.target.value as DigitalDocument['visibilidade']; setVisibility(next); if (next !== 'associados') setAssociationTypes([]); }}><option value="interno">Somente equipe da Biblioteca</option><option value="publico">Público</option><option value="associados">Tipos de associados</option></select>{visibility === 'associados' && <select aria-label={`Tipos de associação com acesso a ${document.titulo}`} className="profile-form-input" multiple value={associationTypes} onChange={(event) => setAssociationTypes(Array.from(event.target.selectedOptions, (option) => option.value))}>{types.map((type) => <option key={type.id} value={type.id}>{type.nome}{type.ativo ? '' : ' (inativo)'}</option>)}</select>}</> : <>{document.visibilidade === 'interno' ? 'Somente equipe da Biblioteca' : document.visibilidade === 'publico' ? 'Público' : 'Tipos de associados'}{document.visibilidade === 'associados' && <p>{document.tipos_associacao.map((id) => types.find((type) => type.id === id)?.nome ?? 'Tipo indisponível').join(' · ')}</p>}</>}</td>
    <td>{canOperate ? <><label><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Publicado</label><br /><label><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Ativo</label></> : <>{document.publicado ? 'Publicado' : 'Não publicado'} · {document.ativo ? 'Ativo' : 'Inativo'}</>}</td>
    <td><div className="admin-page-header"><a className="profile-form-btn profile-form-btn-secondary" href={`/api/biblioteca/documentos/${document.id}`}>Baixar</a>{canOperate && <><button type="button" className="profile-form-btn profile-form-btn-primary" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar'}</button><button type="button" className="profile-form-btn profile-form-btn-secondary" disabled={busy} onClick={remove}>Excluir arquivo</button></>}</div>{canVerify && <button type="button" className="profile-form-btn profile-form-btn-secondary" disabled={verifying || busy || restoring} onClick={verifyIntegrity}>{verifying ? 'Verificando…' : 'Verificar SHA-256'}</button>}{canOperate && <><input ref={restoreInput} type="file" aria-label={`Cópia original para restaurar ${document.titulo}`} accept=".pdf,.rtf,.txt,.odt,.odp,.ods,.doc,.xls,.ppt,.avi,.mpeg,.mp4,.mkv,.wmv,.jpg,.jpeg,.png,.gif,.ogg,.mp3,.wma,.csv" hidden onChange={(event) => { void restoreContent(event.currentTarget.files?.[0]); }} /><button type="button" className="profile-form-btn profile-form-btn-secondary" disabled={busy || restoring} onClick={() => restoreInput.current?.click()}>{restoring ? 'Validando e restaurando…' : 'Restaurar cópia original'}</button></>}{message && <small role="status">{message}</small>}{integrityMessage && <small role="status">{integrityMessage}</small>}</td>
  </tr>;
}

export function DigitalLibraryManager({ works, documents, types, loadError, canOperate, canVerify }: { works: Work[]; documents: DigitalDocument[]; types: AssociationType[]; loadError: boolean; canOperate: boolean; canVerify: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [uploadVisibility, setUploadVisibility] = useState<DigitalDocument['visibilidade']>('interno');

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    form.set('publicado', form.get('publicado') === 'on' ? 'true' : 'false');
    try {
      const response = await fetch('/api/admin/biblioteca/acervo-digital', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Falha ao enviar o arquivo.');
      setMessage('Arquivo adicionado ao acervo digital.'); formElement.reset(); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Falha ao enviar o arquivo.'); }
    finally { setBusy(false); }
  }

  return <div className="area-page">
    <div className="admin-page-header">
      <div>
        <span className="admin-dashboard-kicker">Biblioteca</span>
        <h1 className="admin-page-title">Acervo digital</h1>
        <p className="admin-page-subtitle">Gerencie anexos digitais associados às obras e controle sua publicação no catálogo.</p>
      </div>
    </div>
    {canOperate && <section className="area-section table-surface">
      <h2>Adicionar anexo digital</h2>
      <p>Arquivos ficam em bucket privado. O acesso interno é o padrão; marque publicação e selecione Público para disponibilizar o download no catálogo. Limite: 50 MB por arquivo. Aceitos: PDF, RTF, TXT, ODT, ODP, ODS, DOC, XLS, PPT, AVI, MPEG, MP4, MKV, WMV, JPG, PNG, GIF, OGG, MP3, WMA e CSV.</p>
      <form className="module-grid align-start" onSubmit={upload}>
        <label className="profile-form-field"><span>Obra</span><select className="profile-form-input" name="livro_id" required defaultValue=""><option value="" disabled>Selecione uma obra</option>{works.map((work) => <option key={work.livro_id} value={work.livro_id}>{work.titulo}</option>)}</select></label>
        <label className="profile-form-field"><span>Título do documento</span><input className="profile-form-input" name="titulo" required minLength={2} maxLength={200} /></label>
        <label className="profile-form-field"><span>Arquivo</span><input type="file" name="arquivo" accept=".pdf,.rtf,.txt,.odt,.odp,.ods,.doc,.xls,.ppt,.avi,.mpeg,.mp4,.mkv,.wmv,.jpg,.jpeg,.png,.gif,.ogg,.mp3,.wma,.csv" required /></label>
        <label className="profile-form-field"><span>Visibilidade</span><select className="profile-form-input" name="visibilidade" value={uploadVisibility} onChange={(event) => setUploadVisibility(event.target.value as DigitalDocument['visibilidade'])}><option value="interno">Somente equipe da Biblioteca</option><option value="publico">Público</option><option value="associados">Tipos de associados</option></select></label>
        {uploadVisibility === 'associados' && <label className="profile-form-field"><span>Tipos de associação autorizados</span><select className="profile-form-input" name="tipos_associacao" multiple required size={Math.min(Math.max(types.filter((type) => type.ativo).length, 2), 6)}>{types.filter((type) => type.ativo).map((type) => <option key={type.id} value={type.id}>{type.nome}</option>)}</select><small>{types.some((type) => type.ativo) ? 'Use Ctrl (Windows/Linux) ou Command (Mac) para selecionar um ou mais tipos.' : 'Cadastre um tipo ativo em Biblioteca → Associados → Tipos de associação antes de publicar para associados.'}</small></label>}
        <label className="profile-form-field"><span><input type="checkbox" name="publicado" /> Publicado</span></label>
        <button type="submit" className="profile-form-btn profile-form-btn-primary" disabled={busy || !works.length || (uploadVisibility === 'associados' && !types.some((type) => type.ativo))}>{busy ? 'Enviando…' : 'Adicionar anexo'}</button>
      </form>
      {message && <p role="status">{message}</p>}
    </section>}
    <section className="area-section">
      <h2>Documentos cadastrados</h2>
      {loadError ? <p role="alert">Não foi possível carregar o acervo digital.</p> : <div className="table-surface"><table className="admin-table"><thead><tr><th>Documento</th><th>Cadastrado</th><th>Visibilidade</th><th>Publicação</th><th>Ações</th></tr></thead><tbody>{documents.map((document) => <DigitalDocumentRow key={document.id} document={document} types={types} canOperate={canOperate} canVerify={canVerify} />)}</tbody></table>{!documents.length && <p>Nenhum documento digital cadastrado.</p>}</div>}
    </section>
  </div>;
}
