import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { validateExemplarImportCsv } from '@/lib/biblioteca/csv';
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
    const supabase = createServiceRoleClient();
    const { data: situationRows, error: situationsError } = await supabase.from('biblioteca_situacoes_exemplares')
      .select('codigo').eq('ativo', true).eq('controlado_circulacao', false);
    if (situationsError) throw new Error('Não foi possível validar situações do catálogo.');
    const records = validateExemplarImportCsv(await file.text(), (situationRows ?? []).map((row) => row.codigo));
    if (acao === 'importar') {
      const authenticated = await createClient();
      const { data, error } = await authenticated.rpc('library_import_exemplars_csv', {
        p_items: records.map(({ linha: _linha, ...record }) => record),
      });
      if (error) throw new Error(error.message);
      if (data?.created) revalidatePath('/admin/biblioteca');
      return Response.json({ result: data });
    }
    if (acao !== 'prever') return Response.json({ error: 'Ação inválida.' }, { status: 400 });

    const keys = [...new Set(records.map(keyFor))];
    const { data: books, error: bookError } = await supabase.from('catalogo_livros').select('id,chave_catalogo').in('chave_catalogo', keys);
    if (bookError) throw new Error(bookError.message);
    const bookIds = (books ?? []).map((book) => book.id);
    const { data: works, error: workError } = bookIds.length
      ? await supabase.from('obras').select('livro_id').in('livro_id', bookIds)
      : { data: [], error: null };
    if (workError) throw new Error(workError.message);
    const workIds = new Set((works ?? []).map((work) => work.livro_id));
    const bookByKey = new Map((books ?? []).map((book) => [book.chave_catalogo, book.id]));
    const unresolved = records.filter((record) => !workIds.has(bookByKey.get(keyFor(record)) ?? ''));
    const codes = records.map((record) => record.codigo);
    const { data: existing, error: codeError } = await supabase.from('exemplares').select('codigo').in('codigo', codes);
    if (codeError) throw new Error(codeError.message);
    const existingCodes = new Set((existing ?? []).map((item) => item.codigo));
    return Response.json({ total: records.length, novos: records.filter((record) => !existingCodes.has(record.codigo)).length, existentes: existingCodes.size, obras_nao_localizadas: unresolved.map((record) => record.linha) });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado ao catálogo da Biblioteca.' }, { status: 403 });
    if (error instanceof Error && (error.message.includes('CSV') || error.message.includes('Linha ') || error.message.includes('Cabeçalho') || error.message.includes('O arquivo') || error.message.includes('Códigos de exemplar') || error.message.includes('situação') || error.message.includes('Fornecedor, pedido'))) return Response.json({ error: error.message }, { status: 400 });
    console.error('[biblioteca/exemplares] Falha na importação:', error);
    return Response.json({ error: 'Não foi possível processar a importação dos exemplares.' }, { status: 500 });
  }
}
