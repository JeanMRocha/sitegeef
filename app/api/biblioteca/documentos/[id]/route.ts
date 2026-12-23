import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { requireModuleAccess } from '@/lib/auth/permissions';

const BUCKET = 'biblioteca-digital';
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const RATE_LIMIT_MAX_CLIENTS = 5_000;
const requestBuckets = new Map<string, { count: number; resetAt: number }>();

function getClientKey(request: Request) {
  const realIp = request.headers.get('x-real-ip')?.trim();
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',').map((value) => value.trim()).filter(Boolean).at(-1);
  const userAgent = request.headers.get('user-agent')?.trim();
  return (realIp || forwardedFor || userAgent || 'anonymous').slice(0, 128);
}

function takeDownloadSlot(clientKey: string) {
  const now = Date.now();
  const current = requestBuckets.get(clientKey);
  if (!current || current.resetAt <= now) {
    requestBuckets.delete(clientKey);
    if (requestBuckets.size >= RATE_LIMIT_MAX_CLIENTS) {
      const oldestKey = requestBuckets.keys().next().value;
      if (oldestKey) requestBuckets.delete(oldestKey);
    }
    requestBuckets.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true as const };
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false as const, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1_000)) };
  }
  requestBuckets.delete(clientKey);
  requestBuckets.set(clientKey, { count: current.count + 1, resetAt: current.resetAt });
  return { allowed: true as const };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rateLimit = takeDownloadSlot(getClientKey(request));
  if (!rateLimit.allowed) {
    return Response.json({ error: 'Muitas solicitações de download. Tente novamente em instantes.' }, {
      status: 429,
      headers: { 'Cache-Control': 'private, no-store, max-age=0', 'Retry-After': String(rateLimit.retryAfter) },
    });
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'Documento não encontrado.' }, { status: 404 });
  const admin = createServiceRoleClient();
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
