'use client';

import { useState } from 'react';

type ImportRow = { linha: number; resultado: string; status_associacao: 'ativo' | 'suspenso' };
type ImportResult = {
  total: number;
  aplicar: boolean;
  importadas: number;
  importaveis: number;
  ja_existentes: number;
  com_associacao_ativa: number;
  pessoa_nao_encontrada: number;
  pessoa_ambigua: number;
  pessoa_inativa: number;
  email_duplicado_arquivo: number;
  entrada_invalida: number;
  linhas: ImportRow[];
};

const resultLabels: Record<string, string> = {
  importavel: 'Pronta para importar',
  importada: 'Importada',
  ja_existente: 'Associação já importada',
  associacao_ativa: 'Pessoa já tem associação ativa',
  pessoa_nao_encontrada: 'Pessoa GEEF não encontrada',
  pessoa_ambigua: 'E-mail corresponde a mais de uma pessoa',
  pessoa_inativa: 'Pessoa GEEF inativa',
  email_duplicado_arquivo: 'E-mail repetido no arquivo',
  entrada_invalida: 'Linha inválida',
};

export function ImportarAssociacoesForm({ types }: { types: Array<{ id: string; nome: string }> }) {
  const [file, setFile] = useState<File | null>(null);
  const [typeId, setTypeId] = useState('');
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(action: 'prever' | 'importar') {
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      const form = new FormData();
      form.set('arquivo', file);
      form.set('tipo_associacao_id', typeId);
      form.set('acao', action);
      const response = await fetch('/api/admin/biblioteca/associados/importar', { method: 'POST', body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'Falha ao processar os associados.');
      const data = body.result as ImportResult;
      if (action === 'prever') {
        setPreview(data);
        setResult(null);
        setMessage('Prévia concluída. Nenhum registro foi alterado.');
      } else {
        setResult(data);
        setPreview(null);
        const suspended = data.linhas.filter((row) => row.resultado === 'importada' && row.status_associacao === 'suspenso').length;
        setMessage(`${data.importadas} associação(ões) importada(s), incluindo ${suspended} suspensa(s); ${data.ja_existentes} já existiam, ${data.com_associacao_ativa} foram ignoradas por já terem associação ativa e ${data.email_duplicado_arquivo} por repetição no arquivo.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao processar os associados.');
    } finally {
      setBusy(false);
    }
  }

  const shown = result ?? preview;
  return <section className="table-surface area-section">
    <h2>Importação CSV de associados</h2>
    <p>Use um CSV UTF-8 com cabeçalho <code>member_email,register_date,expire_date</code> exportado pelo SLiMS ou <code>email,inicio_em,fim_em</code> do GEEF. A coluna SLiMS <code>is_pending=1</code> cria uma associação suspensa, sem elegibilidade para circulação. A importação localiza somente pessoas ativas com e-mail único e não cria nem altera o cadastro de Pessoas. E-mails sem correspondência, ambíguos e associações já ativas aparecem na prévia e são ignorados.</p>
    <p>O arquivo pode conter até 500 registros e 2 MB. As associações importadas recebem um novo código de carteirinha GEEF e entram no histórico com auditoria. A repetição do mesmo arquivo não duplica uma vigência já importada.</p>
    <label className="profile-form-field"><span>Tipo local da Biblioteca</span><select className="profile-form-input" value={typeId} onChange={(event) => { setTypeId(event.target.value); setPreview(null); setResult(null); }}><option value="">Sem classificação</option>{types.map((type) => <option key={type.id} value={type.id}>{type.nome}</option>)}</select></label>
    <label className="profile-form-field"><span>Arquivo CSV</span><input type="file" accept=".csv,text/csv" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview(null); setResult(null); setMessage(''); }} /></label>
    <div className="admin-page-header">
      <button type="button" disabled={!file || busy} className="profile-form-btn profile-form-btn-secondary" onClick={() => submit('prever')}>{busy ? 'Processando…' : 'Validar e mostrar prévia'}</button>
      <button type="button" disabled={!file || !preview || preview.importaveis === 0 || busy} className="profile-form-btn profile-form-btn-primary" onClick={() => submit('importar')}>Importar associações válidas</button>
    </div>
    {shown && <>
      <p role="status">{shown.total} linha(s): {shown.importaveis} pronta(s), {shown.importadas} importada(s), {shown.ja_existentes} já existente(s), {shown.com_associacao_ativa} com associação ativa, {shown.pessoa_nao_encontrada} sem pessoa correspondente, {shown.pessoa_ambigua} ambígua(s), {shown.pessoa_inativa} pessoa(s) inativa(s), {shown.email_duplicado_arquivo} e-mail(s) repetido(s) no arquivo, {shown.entrada_invalida} inválida(s).</p>
      <div className="table-surface"><table className="admin-table"><thead><tr><th>Linha</th><th>Resultado</th></tr></thead><tbody>{shown.linhas.map((row) => <tr key={`${row.linha}-${row.resultado}`}><td>{row.linha}</td><td>{row.status_associacao === 'suspenso' && row.resultado === 'importavel' ? 'Pronta para importar suspensa (pendente no SLiMS)' : row.status_associacao === 'suspenso' && row.resultado === 'importada' ? 'Importada suspensa (pendente no SLiMS)' : resultLabels[row.resultado] ?? 'Ignorada'}</td></tr>)}</tbody></table></div>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
