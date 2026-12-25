'use server';

import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';

export type BibliotecaAssociationExportRow = {
  nome: string;
  codigo_cartao: string;
  tipo_associacao: string | null;
  status: string;
  circulacao_bloqueada: boolean;
  inicio_em: string;
  fim_em: string | null;
};

export async function getBibliotecaAssociationExportBatch(search: string, offset: number) {
  await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('biblioteca_exportar_associacoes_csv', {
    p_busca: search || null,
    p_limite: 1000,
    p_offset: offset,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as BibliotecaAssociationExportRow[];
}
