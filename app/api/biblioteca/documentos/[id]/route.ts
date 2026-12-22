import { createServiceRoleClient } from '@/lib/supabase/service-role';
import { requireModuleAccess } from '@/lib/auth/permissions';

const BUCKET = 'biblioteca-digital';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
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
