'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function RemoveOrphanButton({ storagePath }: { storagePath: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function remove() {
    if (!window.confirm(`Remover permanentemente o objeto órfão "${storagePath}" do Storage? Esta ação não pode ser desfeita.`)) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/biblioteca/acervo-digital/remover-orfao', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storage_path: storagePath }),
      });
      const result = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(result.error ?? 'Falha ao remover o objeto.');
      setMessage(response.status === 202 ? 'Removido; auditoria pendente.' : 'Objeto removido e auditado.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao remover o objeto.');
    } finally {
      setBusy(false);
    }
  }

  return <div><button type="button" className="profile-form-btn profile-form-btn-secondary" disabled={busy} onClick={remove}>{busy ? 'Removendo…' : 'Remover órfão'}</button>{message && <small role="status">{message}</small>}</div>;
}
