'use client';

import { useState } from 'react';
import { resolveBibliotecaPessoaPorCarteirinha } from '@/app/admin/biblioteca/actions';

type PersonOption = { id: string; nome: string };

export function PersonSelectWithCardLookup({ people }: { people: PersonOption[] }) {
  const [personId, setPersonId] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  async function lookup() {
    setLoading(true);
    setMessage('');
    try {
      const result = await resolveBibliotecaPessoaPorCarteirinha(code);
      if (!result.success) {
        setIsError(true);
        setMessage(result.message);
      } else {
        setPersonId(result.person.id);
        setIsError(false);
        setMessage(`${result.person.nome} localizada. Situação da associação: ${result.vigency}. A seleção identifica a pessoa; as regras da operação continuam valendo.`);
      }
    } catch {
      setIsError(true);
      setMessage('Não foi possível consultar a carteirinha. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return <div className="admin-form-group">
    <label htmlFor="biblioteca-card-code">Localizar pessoa pela carteirinha</label>
    <div className="library-card-lookup-row">
      <input
        id="biblioteca-card-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void lookup();
          }
        }}
        maxLength={32}
        autoComplete="off"
        className="profile-form-input"
        placeholder="GEEF-BIB-00000001"
        aria-describedby="biblioteca-card-lookup-message"
      />
      <button type="button" className="profile-form-btn profile-form-btn-secondary" onClick={() => void lookup()} disabled={loading || !code.trim()}>
        {loading ? 'Consultando…' : 'Localizar'}
      </button>
    </div>
    <p id="biblioteca-card-lookup-message" className={isError ? 'text-danger' : 'text-sm-muted'} aria-live="polite">{message || 'Leia ou digite o código e pressione Enter para selecionar a pessoa.'}</p>
    <label htmlFor="biblioteca-loan-person">Pessoa *</label>
    <select id="biblioteca-loan-person" name="pessoa_id" required value={personId} onChange={(event) => setPersonId(event.target.value)} className="profile-form-input">
      <option value="">— Selecione —</option>
      {people.map((person) => <option key={person.id} value={person.id}>{person.nome}</option>)}
    </select>
  </div>;
}
