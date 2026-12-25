import { requireModuleAccess } from '@/lib/auth/permissions';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/supabase/service-role';

const BUCKET = 'biblioteca-digital';
const responseHeaders = { 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' };

export async function POST(request: Request) {
  let auditId: string | null = null;
  let admin: ReturnType<typeof createServiceRoleClient> | null = null;
  try {
    await requireModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
    const body = await request.json() as { storage_path?: unknown };
    const storagePath = body.storage_path;
    if (typeof storagePath !== 'string' || storagePath.length < 1 || storagePath.length > 1024) {
      return Response.json({ error: 'Caminho de Storage inválido.' }, { status: 400, headers: responseHeaders });
    }

    const supabase = await createClient();
    const { data: audit, error: auditError } = await supabase.rpc('biblioteca_iniciar_remocao_objeto_orfao', { p_storage_path: storagePath });
    if (auditError || typeof audit !== 'string') {
      const status = auditError?.code === '42501' ? 403 : auditError?.code === 'P0002' ? 404 : auditError?.code === '23514' ? 409 : 503;
      return Response.json({ error: status === 404 ? 'O objeto deixou de existir ou não é mais órfão.' : status === 409 ? 'O objeto não pode ser removido nas condições atuais.' : 'Não foi possível validar o objeto órfão.' }, { status, headers: responseHeaders });
    }
    auditId = audit;

    admin = createServiceRoleClient();
    const { error: removeError } = await admin.storage.from(BUCKET).remove([storagePath]);
    if (removeError) {
      await admin.from('biblioteca_acervo_digital_auditoria_integridade')
        .update({ resultado: 'falhou', valores_novos: { existia: 'sim', erro: 'falha_storage' } }).eq('id', auditId);
      return Response.json({ error: 'O Storage não removeu o objeto. A tentativa ficou registrada no histórico.' }, { status: 503, headers: responseHeaders });
    }

    const separator = storagePath.lastIndexOf('/');
    const folder = separator < 0 ? '' : storagePath.slice(0, separator);
    const fileName = separator < 0 ? storagePath : storagePath.slice(separator + 1);
    const { data: remaining, error: verifyError } = await admin.storage.from(BUCKET).list(folder, { limit: 2, search: fileName });
    const stillExists = remaining?.some((object) => object.name === fileName) ?? false;
    if (verifyError || stillExists) {
      await admin.from('biblioteca_acervo_digital_auditoria_integridade')
        .update({ resultado: verifyError ? 'em_andamento' : 'falhou', valores_novos: { existia: stillExists ? 'sim' : 'desconhecido', erro: verifyError ? 'falha_verificacao' : 'objeto_persistente' } }).eq('id', auditId);
      return Response.json({ error: 'A remoção não pôde ser confirmada. Revise o estado do Storage e o histórico.' }, { status: 503, headers: responseHeaders });
    }

    const { error: auditUpdateError } = await admin.from('biblioteca_acervo_digital_auditoria_integridade')
      .update({ resultado: 'concluido', valores_novos: { existia: false } }).eq('id', auditId);
    if (auditUpdateError) return Response.json({ removed: true, audit: 'em_andamento', warning: 'Objeto removido; auditoria pendente de reconciliação.' }, { status: 202, headers: responseHeaders });
    return Response.json({ removed: true, audit: 'concluido' }, { status: 200, headers: responseHeaders });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Access denied')) {
      return Response.json({ error: 'Acesso negado ao acervo digital da Biblioteca.' }, { status: 403, headers: responseHeaders });
    }
    if (auditId) {
      try {
        if (!admin) throw new Error('Cliente administrativo indisponível.');
        await admin.from('biblioteca_acervo_digital_auditoria_integridade')
          .update({ resultado: 'falhou', valores_novos: { existia: 'desconhecido', erro: 'falha_operacional' } }).eq('id', auditId);
      } catch { /* mantém o evento pendente se o banco também estiver indisponível */ }
    }
    console.error('[biblioteca/acervo-digital] Falha ao remover objeto órfão:', error);
    return Response.json({ error: 'Não foi possível remover o objeto órfão.' }, { status: 503, headers: responseHeaders });
  }
}
