import { revalidatePath, revalidateTag } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const { id } = await params;
    const body = await request.json();
    if (!/^[0-9a-f-]{36}$/i.test(id) || !['interno', 'publico', 'associados'].includes(body.visibilidade) || typeof body.publicado !== 'boolean' || typeof body.ativo !== 'boolean' || !Array.isArray(body.tipos_associacao) || body.tipos_associacao.some((typeId: unknown) => typeof typeId !== 'string' || !/^[0-9a-f-]{36}$/i.test(typeId)) || new Set(body.tipos_associacao).size !== body.tipos_associacao.length) {
      return Response.json({ error: 'Estado de publicação inválido.' }, { status: 400 });
    }
    if (body.visibilidade !== 'associados' && body.tipos_associacao.length) {
      return Response.json({ error: 'Tipos de associação só se aplicam a anexos de associados.' }, { status: 400 });
    }
    if (body.visibilidade === 'associados' && !body.tipos_associacao.length) {
      return Response.json({ error: 'Selecione ao menos um tipo de associação.' }, { status: 400 });
    }
    const supabase = await createClient();
    const { data: previous, error: previousError } = await supabase.from('biblioteca_acervo_digital')
      .select('visibilidade,publicado,ativo').eq('id', id).maybeSingle();
    if (previousError) throw new Error(previousError.message);
    if (!previous) return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    const { data, error } = await supabase.from('biblioteca_acervo_digital')
      .update({ visibilidade: body.visibilidade, publicado: body.publicado, ativo: body.ativo, atualizado_em: new Date().toISOString() })
      .eq('id', id).select('id,visibilidade,publicado,ativo').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    const { error: accessError } = await (supabase as any).rpc('biblioteca_definir_tipos_acesso_anexo', {
      p_documento_id: id,
      p_tipos_associacao_id: body.tipos_associacao,
    });
    if (accessError) {
      await supabase.from('biblioteca_acervo_digital').update(previous).eq('id', id);
      throw new Error(accessError.message);
    }
    revalidateTag('public-library-books');
    revalidatePath('/biblioteca/livros');
    return Response.json({ document: data });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });
    console.error('[biblioteca/acervo-digital] Falha ao atualizar publicação:', error);
    return Response.json({ error: 'Não foi possível atualizar a publicação do documento.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    const supabase = await createClient();
    const { data: document, error: readError } = await supabase.from('biblioteca_acervo_digital')
      .select('id,storage_path').eq('id', id).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!document) return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    const { error: deactivateError } = await supabase.from('biblioteca_acervo_digital')
      .update({ ativo: false, atualizado_em: new Date().toISOString() }).eq('id', id);
    if (deactivateError) throw new Error(deactivateError.message);
    const { error: storageError } = await supabase.storage.from('biblioteca-digital').remove([document.storage_path]);
    if (storageError) return Response.json({ error: 'Documento desativado, mas o arquivo não pôde ser removido. Tente novamente.' }, { status: 503 });
    const { error: deleteError } = await supabase.from('biblioteca_acervo_digital').delete().eq('id', id);
    if (deleteError) throw new Error(deleteError.message);
    revalidateTag('public-library-books');
    revalidatePath('/biblioteca/livros');
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });
    console.error('[biblioteca/acervo-digital] Falha ao excluir documento:', error);
    return Response.json({ error: 'Não foi possível excluir o documento digital.' }, { status: 500 });
  }
}
