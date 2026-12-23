import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Integridade dos arquivos - Biblioteca GEEF' };

type Issue = {
  tipo: 'referencia_sem_objeto' | 'objeto_sem_referencia' | 'metadados_divergentes';
  documento_id: string | null;
  storage_path: string;
  titulo: string | null;
  nome_arquivo: string | null;
  content_type: string | null;
  tamanho_bytes: number | null;
  tamanho_objeto_bytes: number | null;
  ativo: boolean | null;
  publicado: boolean | null;
  visibilidade: string | null;
  criado_em: string | null;
  campos_divergentes: string[];
};

type AuditResult = {
  total: number;
  por_tipo: Record<string, number>;
  limite: number;
  deslocamento: number;
  itens: Issue[];
};

export default async function BibliotecaAcervoIntegridadePage({ searchParams }: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!canOperate) redirect('/admin/biblioteca/acervo-digital');

  const params = await searchParams;
  const pageValue = Number(params.pagina ?? '1');
  const page = Number.isInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 100_000) : 1;
  const pageSize = 25;
  const supabase = await createClient();
  const { data, error } = await (supabase as any).rpc('biblioteca_auditar_storage_acervo_digital', {
    p_limite: pageSize,
    p_deslocamento: (page - 1) * pageSize,
  });
  const result = data as AuditResult | null;
  const totalPages = Math.max(1, Math.ceil(Number(result?.total ?? 0) / pageSize));

  return <div className="area-page">
    <div className="admin-page-header">
      <div>
        <span className="admin-dashboard-kicker">Biblioteca</span>
        <h1 className="admin-page-title">Integridade dos arquivos</h1>
        <p className="admin-page-subtitle">Compara referências cadastradas com os objetos do bucket privado. O relatório não altera nem apaga arquivos.</p>
      </div>
      <Link href="/admin/biblioteca/acervo-digital" className="profile-form-btn profile-form-btn-secondary">Voltar ao acervo digital</Link>
    </div>

    {error || !result ? <div className="admin-card" role="alert">Não foi possível consultar a integridade do Storage.</div> : <>
      <section className="area-panel-grid grid-auto-220" aria-label="Resumo das divergências">
        <div className="admin-card"><p className="text-xs-muted">Divergências encontradas</p><strong>{result.total}</strong></div>
        <div className="admin-card"><p className="text-xs-muted">Referências sem objeto</p><strong>{result.por_tipo?.referencia_sem_objeto ?? 0}</strong></div>
        <div className="admin-card"><p className="text-xs-muted">Objetos sem referência</p><strong>{result.por_tipo?.objeto_sem_referencia ?? 0}</strong></div>
        <div className="admin-card"><p className="text-xs-muted">Metadados divergentes</p><strong>{result.por_tipo?.metadados_divergentes ?? 0}</strong></div>
      </section>

      <section className="area-section" aria-labelledby="storage-integrity-rows">
        <h2 id="storage-integrity-rows">Itens para revisão</h2>
        <div className="table-surface">
          {result.itens.length ? <div className="overflow-x-auto"><table className="admin-table">
            <thead><tr><th>Tipo</th><th>Documento</th><th>Caminho no bucket</th><th>Estado do cadastro</th><th>Data do objeto ou cadastro</th></tr></thead>
            <tbody>{result.itens.map((issue) => <tr key={`${issue.tipo}:${issue.storage_path}`}>
              <td>{issue.tipo === 'referencia_sem_objeto'
                ? 'Registro aponta para objeto ausente'
                : issue.tipo === 'objeto_sem_referencia' ? 'Objeto sem registro no catálogo' : 'Metadados diferentes do objeto'}</td>
              <td>{issue.titulo ?? issue.nome_arquivo ?? 'Sem cadastro associado'}</td>
              <td><code>{issue.storage_path}</code></td>
              <td>{issue.documento_id
                ? issue.tipo === 'metadados_divergentes'
                  ? `Diferem: ${issue.campos_divergentes?.join(', ')} · cadastro ${issue.tamanho_bytes ?? '—'} B · objeto ${issue.tamanho_objeto_bytes ?? '—'} B`
                  : `${issue.ativo ? 'Ativo' : 'Inativo'} · ${issue.publicado ? 'Publicado' : 'Não publicado'}`
                : 'Sem referência no banco'}</td>
              <td>{issue.criado_em ? new Date(issue.criado_em).toLocaleString('pt-BR') : '—'}</td>
            </tr>)}</tbody>
          </table></div> : <p>Nenhuma divergência encontrada no bucket da Biblioteca.</p>}
          <div className="admin-page-header">
            <span>Página {page} de {totalPages} · {result.total} itens</span>
            <div className="form-actions-row">
              {page > 1 && <Link className="profile-form-btn profile-form-btn-secondary" href={`/admin/biblioteca/acervo-digital/integridade?pagina=${page - 1}`}>Anterior</Link>}
              {page < totalPages && <Link className="profile-form-btn profile-form-btn-secondary" href={`/admin/biblioteca/acervo-digital/integridade?pagina=${page + 1}`}>Próxima</Link>}
            </div>
          </div>
        </div>
      </section>
    </>}
  </div>;
}
