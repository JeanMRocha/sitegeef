import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import { BIBLIOTECA_DIGITAL_MAX_FILE_SIZE, resolveBibliotecaDigitalFormat, validateBibliotecaDigitalFile } from '@/lib/biblioteca/digital';
const BUCKET = 'biblioteca-digital';

export async function POST(request: Request) {
  let storagePath: string | null = null;
  try {
    await requireModuleAccess('pode_biblioteca', ['bibliotecario']);
    const form = await request.formData();
    const file = form.get('arquivo');
    const livroId = String(form.get('livro_id') ?? '');
    const title = String(form.get('titulo') ?? '').trim();
    const visibilidade = form.get('visibilidade') === 'publico' ? 'publico' : 'interno';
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
    revalidateTag('public-library-books');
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
