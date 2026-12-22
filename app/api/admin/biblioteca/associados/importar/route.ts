import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { validateBibliotecaAssociationImportCsv } from '@/lib/biblioteca/association-import';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const form = await request.formData();
    const file = form.get('arquivo');
    const acao = form.get('acao');
    const rawTypeId = String(form.get('tipo_associacao_id') ?? '').trim();
    if (!(file instanceof File) || file.size > 2_000_000) return Response.json({ error: 'Selecione um CSV de até 2 MB.' }, { status: 400 });
    if (acao !== 'prever' && acao !== 'importar') return Response.json({ error: 'Ação inválida.' }, { status: 400 });
    if (rawTypeId && !uuidPattern.test(rawTypeId)) return Response.json({ error: 'Tipo de associação inválido.' }, { status: 400 });
    const records = validateBibliotecaAssociationImportCsv(await file.text());
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('biblioteca_importar_associacoes', {
      p_registros: records,
      p_tipo_associacao_id: rawTypeId || null,
      p_aplicar: acao === 'importar',
    });
    if (error) {
      if (error.code === '42501') return Response.json({ error: 'Acesso negado à importação de associados da Biblioteca.' }, { status: 403 });
      if (['23514', '22023', '22P02'].includes(error.code ?? '')) return Response.json({ error: error.message }, { status: 400 });
      throw new Error(error.message);
    }
    if (acao === 'importar') {
      revalidatePath('/admin/biblioteca/associados');
      revalidatePath('/admin/biblioteca');
    }
    return Response.json({ result: data });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado à importação de associados da Biblioteca.' }, { status: 403 });
    if (error instanceof Error && /CSV|Linha |Cabeçalho|arquivo|E-mail|e-mail|vigência/i.test(error.message)) return Response.json({ error: error.message }, { status: 400 });
    console.error('[biblioteca/associados] Falha na importação CSV:', error);
    return Response.json({ error: 'Não foi possível processar a importação de associados.' }, { status: 500 });
  }
}
