import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { validateBibliotecaImportCsv } from '@/lib/biblioteca/csv';
import { revalidatePath } from 'next/cache';

function keyFor(record: { titulo: string; autor: string; isbn: string }) {
  const isbn = record.isbn.toLowerCase().replace(/[^0-9x]/g, '');
  return isbn ? `isbn:${isbn}` : `title:${record.titulo.trim().toLowerCase()}|${record.autor.trim().toLowerCase()}`;
}

export async function POST(request: Request) {
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const form = await request.formData();
    const file = form.get('arquivo');
    const acao = form.get('acao');
    if (!(file instanceof File) || file.size > 2_000_000) return Response.json({ error: 'Selecione um CSV de até 2 MB.' }, { status: 400 });
    const records = validateBibliotecaImportCsv(await file.text());
    if (acao === 'importar') {
      const authenticated = await createClient();
      const { data, error } = await authenticated.rpc('library_import_catalog_csv', {
        p_items: records.map(({ linha: _linha, ...record }) => record),
      });
      if (error) {
        if (error.code === '23514' || error.code === '22023' || error.code === '22P02') return Response.json({ error: error.message }, { status: 400 });
        throw new Error(error.message);
      }
      if (data?.created) revalidatePath('/admin/biblioteca');
      return Response.json({ result: data });
    }
    if (acao !== 'prever') return Response.json({ error: 'Ação inválida.' }, { status: 400 });
    const supabase = createServiceRoleClient();
    let existentes = 0;
    let novos = 0;
    for (const record of records) {
      const { data, error } = await supabase.from('catalogo_livros').select('id').eq('chave_catalogo', keyFor(record)).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) novos += 1;
      else {
        const { count, error: workError } = await supabase.from('obras').select('id', { count: 'exact', head: true }).eq('livro_id', data.id);
        if (workError) throw new Error(workError.message);
        if (count) existentes += 1;
        else novos += 1;
      }
    }
    return Response.json({ total: records.length, novos, existentes });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado ao catálogo da Biblioteca.' }, { status: 403 });
    if (error instanceof Error && (error.message.includes('CSV') || error.message.includes('Linha ') || error.message.includes('Cabeçalho') || error.message.includes('O arquivo') || error.message.includes('Obras repetidas') || error.message.includes('título obrigatório'))) return Response.json({ error: error.message }, { status: 400 });
    console.error('[biblioteca/catalogo] Falha na importação:', error);
    return Response.json({ error: 'Não foi possível processar a importação do catálogo.' }, { status: 500 });
  }
}
