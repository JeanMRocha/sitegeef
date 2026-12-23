import { revalidatePath } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    }
    const supabase = await createClient();
    const { data, error } = await (supabase as any).rpc('biblioteca_reparar_metadados_storage', {
      p_documento_id: id,
    });
    if (error) {
      if (error.code === '42501') return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });
      if (error.code === 'P0002') return Response.json({ error: error.message }, { status: 404 });
      if (error.code === '23514') return Response.json({ error: error.message }, { status: 422 });
      throw new Error(error.message);
    }
    revalidatePath('/admin/biblioteca/acervo-digital/integridade');
    return Response.json({ result: data });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });
    }
    console.error('[biblioteca/acervo-digital] Falha ao reparar metadados:', error);
    return Response.json({ error: 'Não foi possível reparar os metadados do documento.' }, { status: 500 });
  }
}
