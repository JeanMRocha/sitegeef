import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import { BIBLIOTECA_DIGITAL_MAX_FILE_SIZE, resolveBibliotecaDigitalFormat, validateBibliotecaDigitalFile } from '@/lib/biblioteca/digital';
const BUCKET = 'biblioteca-digital';

export async function POST(request: Request) {
  let storagePath: string | null = null;
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const form = await request.formData();
    const file = form.get('arquivo');
    const livroId = String(form.get('livro_id') ?? '');
    const title = String(form.get('titulo') ?? '').trim();
    const visibilityValue = String(form.get('visibilidade') ?? 'interno');
    if (!['interno', 'publico', 'associados'].includes(visibilityValue)) {
      return Response.json({ error: 'Selecione uma visibilidade válida.' }, { status: 400 });
    }
    const visibilidade = visibilityValue as 'interno' | 'publico' | 'associados';
    const tiposAssociacao = form.getAll('tipos_associacao').map((value) => String(value));
    if (tiposAssociacao.some((id) => !/^[0-9a-f-]{36}$/i.test(id)) || new Set(tiposAssociacao).size !== tiposAssociacao.length) {
      return Response.json({ error: 'A seleção dos tipos de associação é inválida.' }, { status: 400 });
    }
    if (visibilidade !== 'associados' && tiposAssociacao.length) {
      return Response.json({ error: 'Tipos de associação só se aplicam a anexos de associados.' }, { status: 400 });
    }
    if (visibilidade === 'associados' && !tiposAssociacao.length) {
      return Response.json({ error: 'Selecione ao menos um tipo de associação.' }, { status: 400 });
    }
    const publicado = form.get('publicado') === 'true';
    if (!(file instanceof File)) return Response.json({ error: 'Selecione um arquivo permitido com até 50 MB.' }, { status: 400 });
    if (!file.size || file.size > BIBLIOTECA_DIGITAL_MAX_FILE_SIZE) return Response.json({ error: 'Selecione um arquivo permitido com até 50 MB.' }, { status: 400 });
    if (title.length < 2 || title.length > 200 || !/^[0-9a-f-]{36}$/i.test(livroId)) {
      return Response.json({ error: 'Informe uma obra e um título de documento válidos.' }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validationError = validateBibliotecaDigitalFile({ name: file.name, type: file.type, size: file.size, header: bytes });
    if (validationError) return Response.json({ error: validationError }, { status: 400 });
    const formato = resolveBibliotecaDigitalFormat(file.name, file.type);
    if (!formato) return Response.json({ error: 'Formato não aceito.' }, { status: 400 });

    const supabase = await createClient();
    if (tiposAssociacao.length) {
      const { data: tipos, error: tiposError } = await (supabase as any).rpc('biblioteca_listar_tipos_associacao', { p_incluir_inativos: false });
      if (tiposError) throw new Error(tiposError.message);
      const permitidos = new Set((tipos ?? []).map((tipo: { id: string }) => tipo.id));
      if (tiposAssociacao.some((id) => !permitidos.has(id))) {
        return Response.json({ error: 'Um ou mais tipos de associação estão inativos ou indisponíveis.' }, { status: 400 });
      }
    }
    const name = file.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 240) || 'documento.pdf';
    storagePath = `${livroId}/${randomUUID()}.${formato.extension}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, bytes, {
      contentType: formato.mimeType,
      cacheControl: '3600',
      upsert: false,
    });
    if (uploadError) throw new Error(uploadError.message);

    const { data, error } = await supabase.from('biblioteca_acervo_digital').insert({
      livro_id: livroId,
      titulo: title,
      nome_arquivo: name,
      storage_path: storagePath,
      content_type: formato.mimeType,
      tamanho_bytes: file.size,
      sha256_hex: createHash('sha256').update(bytes).digest('hex'),
      visibilidade,
      publicado,
    }).select('id,titulo,nome_arquivo,livro_id,visibilidade,publicado,ativo,criado_em').single();
    if (error) {
      await supabase.storage.from(BUCKET).remove([storagePath]);
      storagePath = null;
      throw new Error(error.message);
    }
    if (visibilidade === 'associados') {
      const { error: accessError } = await (supabase as any).rpc('biblioteca_definir_tipos_acesso_anexo', {
        p_documento_id: data.id,
        p_tipos_associacao_id: tiposAssociacao,
      });
      if (accessError) {
        await supabase.from('biblioteca_acervo_digital').delete().eq('id', data.id);
        await supabase.storage.from(BUCKET).remove([storagePath]);
        storagePath = null;
        throw new Error(accessError.message);
      }
    }
    revalidateTag('public-library-books', { expire: 0 });
    revalidatePath('/biblioteca/livros');
    return Response.json({ document: data }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });
    if (storagePath) {
      try { await (await createClient()).storage.from(BUCKET).remove([storagePath]); } catch { /* best-effort cleanup */ }
    }
    console.error('[biblioteca/acervo-digital] Falha no upload:', error);
    return Response.json({ error: 'Não foi possível guardar o documento digital.' }, { status: 500 });
  }
}
