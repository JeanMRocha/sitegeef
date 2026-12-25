'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function RepairMetadataButton({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function repair() {
    if (!window.confirm('Atualizar tamanho e MIME do cadastro usando os metadados do objeto no Storage? A ação será registrada na auditoria.')) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/biblioteca/acervo-digital/${documentId}/reparar-metadados`, { method: 'POST' });
      const body = await response.json().catch(() => null) as { error?: string; result?: { atualizado?: boolean } } | null;
      if (!response.ok) throw new Error(body?.error ?? 'Não foi possível reparar os metadados.');
      setMessage(body?.result?.atualizado ? 'Metadados corrigidos e auditados.' : 'Os metadados já estavam sincronizados.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível reparar os metadados.');
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <button type="button" className="profile-form-btn profile-form-btn-secondary" onClick={repair} disabled={busy}>
      {busy ? 'Reparando…' : 'Corrigir metadados'}
    </button>
    {message && <p role="status" className="text-xs-muted">{message}</p>}
  </div>;
}
