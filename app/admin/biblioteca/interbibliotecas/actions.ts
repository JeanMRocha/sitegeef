'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

const route = '/admin/biblioteca/interbibliotecas';
const transitions = new Set(['em_analise', 'aprovada', 'em_transito', 'recebida', 'devolvida', 'recusada', 'cancelada']);

function text(formData: FormData, key: string, max: number, required = false) {
  const value = String(formData.get(key) ?? '').trim();
  if (required && !value) throw new Error('Preencha os campos obrigatórios.');
  if (value.length > max) throw new Error('Um dos campos ultrapassou o tamanho permitido.');
  return value;
}

export async function createPartner(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const values = {
    p_nome: text(formData, 'nome', 160, true),
    p_sigla: text(formData, 'sigla', 20),
    p_email: text(formData, 'email', 254),
    p_telefone: text(formData, 'telefone', 40),
    p_observacao: text(formData, 'observacao', 1000),
  };
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_interbibliotecas_criar_instituicao', values);
  if (error) redirect(`${route}?erro=instituicao`);
  revalidatePath(route);
  redirect(`${route}?salvo=instituicao`);
}

export async function createInterlibraryRequest(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const partnerId = text(formData, 'instituicao_id', 36, true);
  const direction = text(formData, 'direcao', 10, true);
  const title = text(formData, 'titulo_referencia', 300, true);
  const personId = text(formData, 'pessoa_id', 36);
  const workId = text(formData, 'obra_id', 36);
  const itemId = text(formData, 'exemplar_id', 36);
  if (direction === 'entrada' && !itemId) redirect(`${route}?erro=solicitacao`);
  if (direction !== 'entrada' && direction !== 'saida') redirect(`${route}?erro=solicitacao`);
  if (!/^[0-9a-f-]{36}$/i.test(partnerId) || (personId && !/^[0-9a-f-]{36}$/i.test(personId))
    || (workId && !/^[0-9a-f-]{36}$/i.test(workId)) || (itemId && !/^[0-9a-f-]{36}$/i.test(itemId))) {
    redirect(`${route}?erro=solicitacao`);
  }
  const dueDate = text(formData, 'data_prevista_retorno', 10);
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) redirect(`${route}?erro=solicitacao`);
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_interbibliotecas_criar_solicitacao', {
    p_instituicao_id: partnerId,
    p_direcao: direction,
    p_titulo: title,
    p_autor: text(formData, 'autor_referencia', 300),
    p_isbn: text(formData, 'isbn_referencia', 32),
    p_pessoa_id: personId || null,
    p_obra_id: workId || null,
    p_exemplar_id: itemId || null,
    p_data_prevista_retorno: dueDate || null,
    p_observacao: text(formData, 'observacao', 2000),
  });
  if (error) redirect(`${route}?erro=solicitacao`);
  revalidatePath(route);
  redirect(`${route}?salvo=solicitacao`);
}

export async function transitionInterlibraryRequest(formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const id = text(formData, 'solicitacao_id', 36, true);
  const status = text(formData, 'status', 20, true);
  const date = text(formData, 'data', 10);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !transitions.has(status) || (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
    redirect(`${route}?erro=transicao`);
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('biblioteca_interbibliotecas_transicionar', {
    p_solicitacao_id: id,
    p_status: status,
    p_motivo: text(formData, 'motivo', 1000),
    p_data: date || new Date().toISOString().slice(0, 10),
  });
  if (error) redirect(`${route}?erro=transicao`);
  revalidatePath(route);
  redirect(`${route}?salvo=transicao`);
}
