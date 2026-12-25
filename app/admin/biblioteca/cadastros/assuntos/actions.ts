'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

const route = '/admin/biblioteca/cadastros/assuntos';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const relationTypes = ['mais_amplo', 'relacionado', 'ver_tambem', 'equivalente'] as const;
type RelationType = (typeof relationTypes)[number];

export async function getSubjectRelations() {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  const [{ data: subjects, error: subjectsError }, { data: relations, error: relationsError }] = await Promise.all([
    (supabase as any).from('catalogo_assuntos').select('id,nome,ativo').eq('ativo', true).order('nome').limit(2000),
    (supabase as any).from('catalogo_assunto_relacoes')
      .select('id,assunto_id,relacionado_id,tipo,origem:catalogo_assuntos!catalogo_assunto_relacoes_assunto_id_fkey(nome),destino:catalogo_assuntos!catalogo_assunto_relacoes_relacionado_id_fkey(nome)')
      .order('tipo').limit(5000),
  ]);
  if (subjectsError || relationsError) throw new Error('Não foi possível carregar as relações entre assuntos.');
  return { subjects: subjects ?? [], relations: relations ?? [] };
}

export async function setSubjectRelation(formData: FormData, active: boolean) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const subjectId = String(formData.get('assunto_id') ?? '');
  const relatedId = String(formData.get('relacionado_id') ?? '');
  const relationType = String(formData.get('tipo') ?? '') as RelationType;
  if (!uuidPattern.test(subjectId) || !uuidPattern.test(relatedId) || subjectId === relatedId
    || !relationTypes.includes(relationType)) throw new Error('Selecione dois assuntos e uma relação válidos.');
  const supabase = await createClient();
  const { error } = await supabase.rpc('library_set_subject_relation', {
    p_assunto_id: subjectId, p_relacionado_id: relatedId, p_tipo: relationType, p_ativo: active,
  });
  if (error) throw new Error('Não foi possível salvar a relação. Verifique se a hierarquia não cria um ciclo.');
  revalidatePath(route);
  revalidatePath('/admin/biblioteca/cadastros');
  revalidateTag('public-library-books', { expire: 0 });
}
