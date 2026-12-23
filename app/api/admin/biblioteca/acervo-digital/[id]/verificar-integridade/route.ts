import { createHash } from 'node:crypto';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let canOperate = false;
  try {
    const canConsult = await checkModuleAccess('pode_biblioteca_consultar', ['bibliotecario']);
    canOperate = canConsult || await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  } catch {
    return Response.json({ error: 'Não foi possível confirmar a permissão da Biblioteca.' }, { status: 503 });
  }
  if (!canOperate) return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403 });

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
  }

  try {
    const admin = createServiceRoleClient();
    const { data: document, error: documentError } = await admin.from('biblioteca_acervo_digital')
      .select('storage_path,tamanho_bytes,sha256_hex')
      .eq('id', id)
      .maybeSingle();
    if (documentError) throw new Error(documentError.message);
    if (!document) return Response.json({ error: 'Documento digital não encontrado.' }, { status: 404 });
    if (!Number.isSafeInteger(document.tamanho_bytes) || document.tamanho_bytes < 1 || document.tamanho_bytes > MAX_FILE_SIZE
      || !/^[0-9a-f]{64}$/.test(document.sha256_hex)) {
      return Response.json({ error: 'O cadastro não possui tamanho ou SHA-256 válido para a verificação.' }, { status: 422 });
    }

    const separator = document.storage_path.lastIndexOf('/');
    const folder = separator >= 0 ? document.storage_path.slice(0, separator) : '';
    const fileName = separator >= 0 ? document.storage_path.slice(separator + 1) : document.storage_path;
    const { data: objects, error: listError } = await admin.storage.from('biblioteca-digital')
      .list(folder, { limit: 2, search: fileName });
    if (listError) throw new Error(listError.message);
    const object = objects?.find((item) => item.name === fileName);
    if (!object) return Response.json({ error: 'O arquivo não existe no Storage.' }, { status: 404 });
    const storageSize = Number(object.metadata?.size);
    if (!Number.isSafeInteger(storageSize) || storageSize < 1 || storageSize > MAX_FILE_SIZE) {
      return Response.json({ error: 'O tamanho do objeto no Storage está fora do limite de verificação de 50 MB.' }, { status: 422 });
    }

    const { data: file, error: downloadError } = await admin.storage.from('biblioteca-digital').download(document.storage_path);
    if (downloadError || !file) throw new Error(downloadError?.message ?? 'Download interno do objeto falhou.');
    if (file.size !== storageSize || file.size > MAX_FILE_SIZE) {
      return Response.json({ error: 'O tamanho recebido não confere com os metadados do Storage.' }, { status: 422 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const actualSha256 = createHash('sha256').update(bytes).digest('hex');
    const hashMatches = actualSha256 === document.sha256_hex;
    return Response.json({
      hashMatches,
      sizeMatches: bytes.length === document.tamanho_bytes,
      storageMetadataMatches: bytes.length === storageSize,
      expectedSha256: document.sha256_hex,
      actualSha256,
      sizeBytes: bytes.length,
    }, { headers: { 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    console.error('[biblioteca/acervo-digital] Falha ao verificar integridade do conteúdo:', error);
    return Response.json({ error: 'Não foi possível verificar o conteúdo do documento.' }, { status: 503 });
  }
}
