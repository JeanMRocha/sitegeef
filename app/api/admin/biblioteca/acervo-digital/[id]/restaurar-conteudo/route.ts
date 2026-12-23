import { createHash, randomUUID } from 'node:crypto';
import { requireModuleAccess } from '@/lib/auth/permissions';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { BIBLIOTECA_DIGITAL_MAX_FILE_SIZE, validateBibliotecaDigitalFile } from '@/lib/biblioteca/digital';

const BUCKET = 'biblioteca-digital';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let admin: ReturnType<typeof createServiceRoleClient> | null = null;
  let newStoragePath: string | null = null;
  let auditId: string | null = null;
  try {
    const operator = await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    }
    const contentLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > BIBLIOTECA_DIGITAL_MAX_FILE_SIZE + 1_048_576) {
      return Response.json({ error: 'O envio ultrapassa o limite de 50 MB.' }, { status: 413 });
    }
    const form = await request.formData();
    const file = form.get('arquivo');
    if (!(file instanceof File) || file.size < 1 || file.size > BIBLIOTECA_DIGITAL_MAX_FILE_SIZE) {
      return Response.json({ error: 'Selecione a cópia original com até 50 MB.' }, { status: 400 });
    }

    admin = createServiceRoleClient();
    const { data: document, error: documentError } = await admin.from('biblioteca_acervo_digital')
      .select('id,livro_id,nome_arquivo,storage_path,content_type,tamanho_bytes,sha256_hex')
      .eq('id', id)
      .maybeSingle();
    if (documentError) throw new Error(documentError.message);
    if (!document) return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    if (!/^[0-9a-f]{64}$/.test(document.sha256_hex)) {
      return Response.json({ error: 'O cadastro não possui SHA-256 válido para validar a cópia original.' }, { status: 422 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const validationError = validateBibliotecaDigitalFile({
      name: document.nome_arquivo,
      type: document.content_type,
      size: bytes.byteLength,
      header: bytes,
    });
    if (validationError) return Response.json({ error: validationError }, { status: 422 });
    const sourceSha256 = createHash('sha256').update(bytes).digest('hex');
    if (sourceSha256 !== document.sha256_hex) {
      return Response.json({ error: 'A cópia enviada não corresponde ao SHA-256 original registrado.' }, { status: 422 });
    }

    let previousSha256: string | null = null;
    let previousSize: number | null = null;
    const separator = document.storage_path.lastIndexOf('/');
    const folder = separator >= 0 ? document.storage_path.slice(0, separator) : '';
    const objectName = separator >= 0 ? document.storage_path.slice(separator + 1) : document.storage_path;
    const { data: objects, error: listError } = await admin.storage.from(BUCKET).list(folder, { limit: 2, search: objectName });
    if (listError) throw new Error(listError.message);
    const currentObject = objects?.find((object) => object.name === objectName);
    if (currentObject) {
      previousSize = Number(currentObject.metadata?.size);
      if (Number.isSafeInteger(previousSize) && previousSize > 0 && previousSize <= BIBLIOTECA_DIGITAL_MAX_FILE_SIZE) {
        const { data: currentFile, error: downloadError } = await admin.storage.from(BUCKET).download(document.storage_path);
        if (downloadError || !currentFile) throw new Error(downloadError?.message ?? 'Não foi possível inspecionar o conteúdo atual.');
        const currentBytes = new Uint8Array(await currentFile.arrayBuffer());
        if (currentBytes.byteLength !== previousSize) throw new Error('O conteúdo atual mudou durante a verificação. Tente novamente.');
        previousSha256 = createHash('sha256').update(currentBytes).digest('hex');
        if (previousSha256 === document.sha256_hex && currentBytes.byteLength === bytes.byteLength) {
          return Response.json({ error: 'O objeto atual já confere com o SHA-256 registrado.' }, { status: 409 });
        }
      }
    }

    const extension = document.nome_arquivo.split('.').pop()?.toLowerCase() ?? 'bin';
    newStoragePath = `${document.livro_id}/${randomUUID()}.${extension}`;
    const { data: audit, error: auditInsertError } = await admin.from('biblioteca_acervo_digital_auditoria_integridade')
      .insert({
        documento_id: document.id,
        storage_path: newStoragePath,
        registrado_por: operator.id,
        tipo_evento: 'conteudo_restaurado',
        resultado: 'em_andamento',
        valores_anteriores: { storage_path: document.storage_path, sha256_hex: previousSha256, tamanho_bytes: previousSize },
        valores_novos: { storage_path: newStoragePath, sha256_hex: sourceSha256, tamanho_bytes: bytes.byteLength },
      })
      .select('id')
      .single();
    if (auditInsertError || !audit?.id) throw new Error(auditInsertError?.message ?? 'Não foi possível iniciar a auditoria da restauração.');
    auditId = audit.id;

    const { error: uploadError } = await admin.storage.from(BUCKET).upload(newStoragePath, bytes, {
      contentType: document.content_type,
      cacheControl: '3600',
      upsert: false,
    });
    if (uploadError) {
      await admin.from('biblioteca_acervo_digital_auditoria_integridade').update({ resultado: 'falhou' }).eq('id', auditId);
      return Response.json({ error: 'Não foi possível armazenar a cópia original validada.' }, { status: 503 });
    }

    const { data: updatedDocument, error: updateError } = await admin.from('biblioteca_acervo_digital')
      .update({ storage_path: newStoragePath, tamanho_bytes: bytes.byteLength, atualizado_em: new Date().toISOString() })
      .eq('id', document.id)
      .eq('storage_path', document.storage_path)
      .eq('sha256_hex', document.sha256_hex)
      .select('id')
      .maybeSingle();
    if (updateError || !updatedDocument) {
      await admin.storage.from(BUCKET).remove([newStoragePath]);
      await admin.from('biblioteca_acervo_digital_auditoria_integridade').update({ resultado: 'falhou' }).eq('id', auditId);
      newStoragePath = null;
      return Response.json({ error: 'O documento mudou durante a restauração. Nenhum conteúdo foi substituído; confira o cadastro e tente novamente.' }, { status: updateError ? 503 : 409 });
    }

    const { error: auditUpdateError } = await admin.from('biblioteca_acervo_digital_auditoria_integridade')
      .update({ resultado: 'concluido' })
      .eq('id', auditId);
    newStoragePath = null;
    if (auditUpdateError) {
      return Response.json({ restored: true, audit: 'em_andamento', warning: 'Restauração feita; a trilha ficou pendente de reconciliação.' }, { status: 202 });
    }
    return Response.json({ restored: true, audit: 'concluido' }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });
    }
    if (newStoragePath && admin) {
      try { await admin.storage.from(BUCKET).remove([newStoragePath]); } catch { /* preserve audit outcome below */ }
    }
    if (auditId && admin) {
      try { await admin.from('biblioteca_acervo_digital_auditoria_integridade').update({ resultado: 'falhou' }).eq('id', auditId); } catch { /* leave the event visible for reconciliation */ }
    }
    console.error('[biblioteca/acervo-digital] Falha ao restaurar conteúdo:', error);
    return Response.json({ error: 'Não foi possível restaurar o conteúdo do documento.' }, { status: 503 });
  }
}
