import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getDepartamentos, toggleDepartamentoStatus } from './actions';
import { AdminPageTitleAdd } from '@/components/admin/admin-page-title-add';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';

export const metadata = {
  title: 'Departamentos - Admin GEEF',
};

type DepartamentoListItem = {
  id: string;
  nome: string;
  descricao?: string | null;
  codigo_feb?: string | null;
  base_feb?: boolean | null;
  ativo?: boolean | null;
  coordenador_id?: string | null;
  departamento_membros?: Array<{ pessoa_id?: string | null }>;
  departamento_funcoes?: Array<{ id: string; ativo?: boolean | null }>;
};

type DepartamentosSearchParams = {
  page?: string;
};

async function handleToggleDepartamento(formData: FormData) {
  'use server';
  const id = String(formData.get('departamento_id') ?? '');
  const nextAtivo = String(formData.get('next_ativo') ?? '') === 'true';
  const result = await toggleDepartamentoStatus(id, nextAtivo);
  redirect(
    buildFlashNoticeUrl('/admin/departamentos', {
      variant: result.success ? 'success' : 'error',
      message: result.success
        ? nextAtivo ? 'Departamento ativado.' : 'Departamento desativado.'
        : 'Não foi possível alterar o status do departamento.',
    }),
  );
}

async function DepartamentosList({ searchParams }: { searchParams: DepartamentosSearchParams }) {
  const page = Number.parseInt(searchParams.page || '1', 10);
  const { departamentos, total, pageSize } = await getDepartamentos(page, true);
  const departamentoList = departamentos as DepartamentoListItem[];
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="area-page">
      <AdminPageTitleAdd title="Departamentos (Base FEB)" href="/admin/departamentos/novo" />

      <section className="area-section">
        <div className="admin-card panel-accent-card">
          {departamentoList.length === 0 ? (
            <div className="area-empty">
              <p>Nenhum departamento cadastrado.</p>
              <Link href="/admin/departamentos/novo" className="admin-btn admin-btn-primary mt-1">
                ➕ Criar primeiro departamento
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Base FEB</th>
                    <th>Status</th>
                    <th>Funções</th>
                    <th>Membros</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {departamentoList.map((dept) => {
                    const funcoesAtivas = (dept.departamento_funcoes ?? []).filter((f) => f.ativo !== false).length;
                    const ativo = dept.ativo !== false;
                    return (
                      <tr key={dept.id}>
                        <td>
                          <strong>{dept.nome}</strong>
                          {dept.descricao && (
                            <div className="text-sm-muted">
                              {dept.descricao.substring(0, 60)}
                              {dept.descricao.length > 60 ? '...' : ''}
                            </div>
                          )}
                        </td>
                        <td>
                          {dept.base_feb ? (
                            <span className="inline-status inline-status-info">
                              {dept.codigo_feb ?? 'FEB'}
                            </span>
                          ) : (
                            <span className="text-sm-muted">Personalizado</span>
                          )}
                        </td>
                        <td>
                          <span className={ativo ? 'inline-status inline-status-success' : 'inline-status inline-status-warning'}>
                            {ativo ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td className="text-sm-muted">
                          <strong>{funcoesAtivas}</strong>
                        </td>
                        <td className="text-sm-muted">
                          <strong>{dept.departamento_membros?.length || 0}</strong>
                        </td>
                        <td>
                          <div className="module-grid align-start">
                            <Link href={`/admin/departamentos/${dept.id}`} className="admin-btn admin-btn-small">
                              ✏️ Gerenciar
                            </Link>
                            <form action={handleToggleDepartamento}>
                              <input type="hidden" name="departamento_id" value={dept.id} />
                              <input type="hidden" name="next_ativo" value={ativo ? 'false' : 'true'} />
                              <button type="submit" className="admin-btn admin-btn-secondary admin-btn-small">
                                {ativo ? 'Desativar' : 'Ativar'}
                              </button>
                            </form>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {totalPages > 1 && (
        <div className="page-pagination">
          {page > 1 && (
            <Link href={`/admin/departamentos?page=${page - 1}`} className="admin-btn admin-btn-secondary">
              ← Anterior
            </Link>
          )}
          <span className="page-pagination-label">
            Página {page} de {totalPages}
          </span>
          {page < totalPages && (
            <Link href={`/admin/departamentos?page=${page + 1}`} className="admin-btn admin-btn-secondary">
              Próxima →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

type DepartamentosPageParams = {
  page?: string;
};

export default async function DepartamentosPage({
  searchParams,
}: {
  searchParams: Promise<DepartamentosPageParams>;
}) {
  const resolvedSearchParams = await searchParams;

  return (
    <Suspense fallback={<div className="suspense-center">Carregando...</div>}>
      <DepartamentosList searchParams={resolvedSearchParams} />
    </Suspense>
  );
}
