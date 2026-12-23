import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { checkModuleAccess } from '@/lib/auth/permissions';
import { RepairMetadataButton } from './repair-metadata-button';
import { RemoveOrphanButton } from './remove-orphan-button';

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

type RepairEvent = {
  id: string;
  documento_id: string;
  storage_path: string;
  registrado_por: string;
  tipo_evento?: 'metadados_corrigidos' | 'conteudo_restaurado' | 'objeto_orfao_removido' | 'documento_removido';
  resultado?: 'em_andamento' | 'concluido' | 'falhou';
  valores_anteriores: { tamanho_bytes?: number; content_type?: string; storage_path?: string; sha256_hex?: string };
  valores_novos: { tamanho_bytes?: number; content_type?: string; storage_path?: string; sha256_hex?: string; registro_removido?: boolean; objeto_removido?: boolean };
  registrado_em: string;
};

type RepairHistoryResult = { total: number; itens: RepairEvent[] };

export default async function BibliotecaAcervoIntegridadePage({ searchParams }: {
  searchParams: Promise<{ pagina?: string; historicoPagina?: string }>;
}) {
  const canOperate = await checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']);
  if (!canOperate) redirect('/admin/biblioteca/acervo-digital');

  const params = await searchParams;
  const pageValue = Number(params.pagina ?? '1');
  const page = Number.isInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 100_000) : 1;
  const historyPageValue = Number(params.historicoPagina ?? '1');
  const historyPage = Number.isInteger(historyPageValue) && historyPageValue > 0 ? Math.min(historyPageValue, 100_000) : 1;
  const pageSize = 25;
  const supabase = await createClient();
  const { data, error } = await (supabase as any).rpc('biblioteca_auditar_storage_acervo_digital', {
    p_limite: pageSize,
    p_deslocamento: (page - 1) * pageSize,
  });
  const { data: historyData, error: historyError } = await (supabase as any).rpc('biblioteca_listar_reparos_metadados_storage', {
    p_limite: pageSize,
    p_deslocamento: (historyPage - 1) * pageSize,
  });
  const result = data as AuditResult | null;
  const history = historyData as RepairHistoryResult | null;
  const totalPages = Math.max(1, Math.ceil(Number(result?.total ?? 0) / pageSize));

  return <div className="area-page">
    <div className="admin-page-header">
      <div>
        <span className="admin-dashboard-kicker">Biblioteca</span>
        <h1 className="admin-page-title">Integridade dos arquivos</h1>
        <p className="admin-page-subtitle">Compara referências cadastradas com os objetos do bucket privado. Correções de metadados são manuais e auditadas; nenhum arquivo é apagado.</p>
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
            <thead><tr><th>Tipo</th><th>Documento</th><th>Caminho no bucket</th><th>Estado do cadastro</th><th>Data do objeto ou cadastro</th><th>Ação</th></tr></thead>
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
              <td>{issue.tipo === 'metadados_divergentes' && issue.documento_id
                ? <RepairMetadataButton documentId={issue.documento_id} />
                : issue.tipo === 'objeto_sem_referencia'
                  ? <RemoveOrphanButton storagePath={issue.storage_path} />
                : '—'}</td>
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
    <section className="area-section" aria-labelledby="storage-repair-history">
      <h2 id="storage-repair-history">Histórico de manutenção do Storage</h2>
      {historyError || !history ? <div className="admin-card" role="alert">Não foi possível consultar o histórico de reparos.</div> : history.itens.length === 0
        ? <p>Nenhum reparo foi registrado.</p>
        : <div className="table-surface overflow-x-auto"><table className="admin-table">
          <thead><tr><th>Quando</th><th>Evento / resultado</th><th>Documento e caminho</th><th>Operador (ID)</th><th>Antes</th><th>Depois</th></tr></thead>
          <tbody>{history.itens.map((event) => <tr key={event.id}>
            <td>{new Date(event.registrado_em).toLocaleString('pt-BR')}</td>
            <td>{event.tipo_evento === 'conteudo_restaurado' ? 'Conteúdo restaurado' : event.tipo_evento === 'objeto_orfao_removido' ? 'Objeto órfão removido' : event.tipo_evento === 'documento_removido' ? 'Documento digital removido' : 'Metadados corrigidos'}<br /><span className="text-sm-muted">{event.resultado ?? 'concluido'}</span></td>
            <td><code>{event.storage_path}</code></td>
            <td><code>{event.registrado_por}</code></td>
            <td>{event.tipo_evento === 'objeto_orfao_removido' ? 'Objeto órfão identificado' : event.valores_anteriores.tamanho_bytes != null ? `${event.valores_anteriores.tamanho_bytes} B · ${event.valores_anteriores.content_type ?? 'MIME n/d'}${event.valores_anteriores.sha256_hex ? ` · SHA-256 ${event.valores_anteriores.sha256_hex.slice(0, 16)}` : ''}` : <>{event.valores_anteriores.storage_path ?? 'Arquivo ausente'}<br /><code>{event.valores_anteriores.sha256_hex?.slice(0, 16) ?? 'SHA-256 n/d'}</code></>}</td>
            <td>{event.tipo_evento === 'objeto_orfao_removido' ? event.resultado === 'concluido' ? 'Objeto removido' : event.resultado === 'falhou' ? 'Remoção falhou' : 'Aguardando confirmação' : event.tipo_evento === 'documento_removido' ? `Registro ${event.valores_novos.registro_removido ? 'removido' : 'mantido'} · objeto ${event.valores_novos.objeto_removido ? 'removido' : event.resultado === 'em_andamento' ? 'pendente' : 'mantido'}` : event.valores_novos.tamanho_bytes != null ? `${event.valores_novos.tamanho_bytes} B · ${event.valores_novos.content_type ?? 'MIME n/d'}` : <>{event.valores_novos.storage_path ?? 'Caminho pendente'}<br /><code>{event.valores_novos.sha256_hex?.slice(0, 16) ?? 'SHA-256 n/d'}</code></>}</td>
          </tr>)}</tbody>
        </table><div className="admin-page-header"><span>Página {historyPage} de {Math.max(1, Math.ceil(history.total / pageSize))} · {history.total} eventos registrados</span><div className="form-actions-row">
          {historyPage > 1 && <Link className="profile-form-btn profile-form-btn-secondary" href={`/admin/biblioteca/acervo-digital/integridade?pagina=${page}&historicoPagina=${historyPage - 1}`}>Histórico anterior</Link>}
          {historyPage * pageSize < history.total && <Link className="profile-form-btn profile-form-btn-secondary" href={`/admin/biblioteca/acervo-digital/integridade?pagina=${page}&historicoPagina=${historyPage + 1}`}>Próximo histórico</Link>}
        </div></div></div>}
    </section>
  </div>;
}
