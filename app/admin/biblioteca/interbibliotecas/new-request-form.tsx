'use client';

import { useState } from 'react';
import { createInterlibraryRequest } from './actions';

type Partner = { id: string; nome: string; sigla: string | null };
type AvailableItem = { id: string; codigo: string; titulo: string; autor: string | null; isbn: string | null };

export function NewInterlibraryRequestForm({ partners, availableItems }: {
  partners: Partner[];
  availableItems: AvailableItem[];
}) {
  const [direction, setDirection] = useState<'entrada' | 'saida'>('saida');
  return <form action={createInterlibraryRequest} className="admin-form module-grid align-start">
    <label className="profile-form-field"><span>Instituição parceira</span><select name="instituicao_id" required defaultValue="" className="profile-form-input"><option value="" disabled>Selecione</option>{partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.nome}{partner.sigla ? ` (${partner.sigla})` : ''}</option>)}</select></label>
    <label className="profile-form-field"><span>Direção</span><select name="direcao" value={direction} onChange={(event) => setDirection(event.target.value as 'entrada' | 'saida')} className="profile-form-input"><option value="saida">Solicitar empréstimo a outra biblioteca</option><option value="entrada">Emprestar exemplar do GEEF a outra biblioteca</option></select></label>
    <label className="profile-form-field"><span>Exemplar GEEF</span><select name="exemplar_id" required={direction === 'entrada'} defaultValue="" className="profile-form-input"><option value="">{direction === 'entrada' ? 'Selecione um exemplar disponível' : 'Não se aplica ao pedido enviado'}</option>{availableItems.map((item) => <option key={item.id} value={item.id}>{item.titulo} · {item.codigo}{item.autor ? ` · ${item.autor}` : ''}{item.isbn ? ` · ISBN ${item.isbn}` : ''}</option>)}</select><small>{direction === 'entrada' ? 'O exemplar ficará bloqueado para empréstimos e reservas locais quando o pedido for aprovado.' : 'O item emprestado por outra biblioteca não é um exemplar do acervo GEEF.'}</small></label>
    <label className="profile-form-field"><span>Título de referência</span><input name="titulo_referencia" required maxLength={300} className="profile-form-input" /></label>
    <label className="profile-form-field"><span>Autor</span><input name="autor_referencia" maxLength={300} className="profile-form-input" /></label>
    <label className="profile-form-field"><span>ISBN ou identificador</span><input name="isbn_referencia" maxLength={32} className="profile-form-input" /></label>
    <label className="profile-form-field"><span>Data prevista para devolução</span><input type="date" name="data_prevista_retorno" className="profile-form-input" /></label>
    <label className="profile-form-field"><span>Observação</span><input name="observacao" maxLength={2000} className="profile-form-input" /></label>
    <button type="submit" className="profile-form-btn profile-form-btn-primary">Registrar solicitação</button>
  </form>;
}
