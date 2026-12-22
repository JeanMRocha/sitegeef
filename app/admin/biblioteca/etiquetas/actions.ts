"use server";

import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export async function getExemplarLabels(search = '') {
  await requireModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
  const supabase = await createClient();
  let query = supabase.from('exemplares').select('id,codigo,localizacao,obra:obras(titulo,classificacao,numero_chamada)').order('codigo').limit(300);
  const normalized = search.trim().slice(0, 80);
  if (normalized) query = query.ilike('codigo', `%${normalized}%`);
  const { data, error } = await query;
  if (error) throw new Error('Não foi possível carregar os exemplares para impressão.');
  return data ?? [];
}
