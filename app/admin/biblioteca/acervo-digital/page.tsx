import { createClient } from '@/lib/supabase/server';
import { DigitalLibraryManager } from './manager';
import { checkModuleAccess } from '@/lib/auth/permissions';
import Link from 'next/link';

export const metadata = { title: 'Acervo digital - Biblioteca GEEF' };

export default async function AcervoDigitalPage() {
  const supabase = await createClient();
  const [workResult, documentResult, typeResult, accessResult, canOperate, canConsult] = await Promise.all([
    supabase.from('obras').select('livro_id,titulo').eq('ativo', true).order('titulo').limit(1000),
    supabase.from('biblioteca_acervo_digital').select('id,livro_id,titulo,nome_arquivo,tamanho_bytes,visibilidade,publicado,ativo,criado_em,livro:catalogo_livros(titulo)').order('criado_em', { ascending: false }).limit(1000),
    (supabase as any).rpc('biblioteca_listar_tipos_associacao', { p_incluir_inativos: true }),
    (supabase as any).from('biblioteca_acervo_digital_tipos_associacao').select('documento_id,tipo_associacao_id'),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
    checkModuleAccess('pode_biblioteca_consultar', ['bibliotecario']),
  ]);
  const accessByDocument = new Map<string, string[]>();
  for (const row of accessResult.data ?? []) {
    accessByDocument.set(row.documento_id, [...(accessByDocument.get(row.documento_id) ?? []), row.tipo_associacao_id]);
  }
  const documents = (documentResult.data ?? []).map((document) => ({
    ...document,
    tipos_associacao: accessByDocument.get(document.id) ?? [],
  }));
  return <>
    {canOperate && <div className="admin-page-header">
      <span />
      <Link href="/admin/biblioteca/acervo-digital/integridade" className="profile-form-btn profile-form-btn-secondary">Auditoria de arquivos no Storage</Link>
    </div>}
    <DigitalLibraryManager
      works={workResult.data ?? []}
      documents={documents}
      types={typeResult.data ?? []}
      loadError={Boolean(workResult.error || documentResult.error || typeResult.error || accessResult.error)}
      canOperate={canOperate}
      canVerify={canOperate || canConsult}
    />
  </>;
}
