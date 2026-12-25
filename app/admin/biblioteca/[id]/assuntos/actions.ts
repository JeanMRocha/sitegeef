'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getWorkSubjects(workId: string) {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  if (!uuidPattern.test(workId)) throw new Error('Obra inválida.');
  const supabase = await createClient();
  const [{ data: work, error: workError }, { data: subjects, error: subjectsError }] = await Promise.all([
    supabase.from('obras').select('id,livro_id,titulo').eq('id', workId).maybeSingle(),
    (supabase as any).from('catalogo_assuntos').select('id,nome,ativo').order('nome').limit(2000),
  ]);
  if (workError || !work?.livro_id || subjectsError) throw new Error('Não foi possível carregar os assuntos desta obra.');
  const { data: assignments, error } = await (supabase as any).from('catalogo_livro_assuntos')
    .select('assunto_id,principal').eq('livro_id', work.livro_id);
  if (error) throw new Error('Não foi possível carregar os assuntos atribuídos à obra.');
  return { work, subjects: subjects ?? [], assignments: assignments ?? [] };
}

export async function setWorkSubjects(workId: string, formData: FormData) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!uuidPattern.test(workId)) throw new Error('Obra inválida.');
  const ids = formData.getAll('assunto_id').map(String);
  const principalId = String(formData.get('assunto_principal_id') ?? '');
  if (ids.length > 50 || ids.some((id) => !uuidPattern.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Selecione até 50 assuntos ativos e sem duplicações.');
  }
  if (principalId && !uuidPattern.test(principalId)) throw new Error('Seleção de assunto principal inválida.');
  const orderedIds = principalId && ids.includes(principalId) ? [principalId, ...ids.filter((id) => id !== principalId)] : ids;
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_set_work_subjects', { p_obra_id: workId, p_assunto_ids: orderedIds });
  if (error) throw new Error('Não foi possível salvar os assuntos da obra.');
  revalidatePath(`/admin/biblioteca/${workId}`);
  revalidatePath(`/admin/biblioteca/${workId}/assuntos`);
  revalidatePath('/admin/biblioteca');
  revalidatePath('/biblioteca/livros');
  revalidateTag('public-library-books', { expire: 0 });
}
