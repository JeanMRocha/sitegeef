import { createHash } from 'node:crypto';
import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { requireModuleAccess } from '@/lib/auth/permissions';

const BUCKET = 'biblioteca-digital';

function getClientKey(request: Request) {
  const realIp = request.headers.get('x-real-ip')?.trim();
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',').map((value) => value.trim()).filter(Boolean)[0];
  const userAgent = request.headers.get('user-agent')?.trim();
  return (realIp || forwardedFor || userAgent || 'anonymous').slice(0, 128);
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: 'Documento não encontrado.' }, {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' },
    });
  }

  let admin: ReturnType<typeof createServiceRoleClient>;
  let rateLimit = { permitido: false, retry_after_segundos: 0 };
  try {
    admin = createServiceRoleClient();
    const clientHash = createHash('sha256').update(getClientKey(request)).digest('hex');
    const { data, error } = await admin.rpc('biblioteca_tomar_cota_url_assinada', {
      p_chave_cliente_hash: clientHash,
    });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row || typeof row.permitido !== 'boolean' || !Number.isInteger(row.retry_after_segundos)) {
      throw error ?? new Error('Resposta inválida do limitador de URLs assinadas.');
    }
    rateLimit = row;
  } catch (error) {
    console.error('[biblioteca/acervo-digital] Limitador de URLs indisponível:', error);
    return Response.json({ error: 'Não foi possível validar a solicitação de download.' }, {
      status: 503,
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    });
  }
  if (!rateLimit.permitido) {
    return Response.json({ error: 'Muitas solicitações de download. Tente novamente em instantes.' }, {
      status: 429,
      headers: { 'Cache-Control': 'private, no-store, max-age=0', 'Retry-After': String(rateLimit.retry_after_segundos) },
    });
  }
  const { data: document, error } = await admin.from('biblioteca_acervo_digital')
    .select('storage_path,nome_arquivo,visibilidade,publicado,ativo')
    .eq('id', id).maybeSingle();
  if (error || !document || !document.ativo) return Response.json({ error: 'Documento não encontrado.' }, { status: 404 });

  const publicAccess = document.visibilidade === 'publico' && document.publicado;
  let memberAccess = false;
  if (!publicAccess) {
    try { await requireModuleAccess('pode_biblioteca', ['bibliotecario']); }
    catch {
      if (document.visibilidade === 'associados' && document.publicado) {
        const userClient = await import('@/lib/supabase/server').then(({ createClient }) => createClient());
        const { data, error: accessError } = await (userClient as any).rpc('biblioteca_pode_acessar_anexo_associado', { p_documento_id: id });
        memberAccess = !accessError && data === true;
      }
      if (!memberAccess) return Response.json({ error: 'Acesso negado ao documento digital.' }, { status: 403 });
    }
  }

  const { data: signed, error: signError } = await admin.storage.from(BUCKET)
    .createSignedUrl(document.storage_path, 60, { download: document.nome_arquivo });
  if (signError || !signed?.signedUrl) {
    console.error('[biblioteca/acervo-digital] Falha ao assinar download:', signError);
    return Response.json({ error: 'Não foi possível disponibilizar o documento.' }, { status: 503 });
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: signed.signedUrl,
      'Cache-Control': 'private, no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
