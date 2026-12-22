import Link from 'next/link';
import { ImportarAssociacoesForm } from './importar-associacoes-form';
import { getBibliotecaTiposAssociacao } from '../../actions';
import { checkModuleAccess } from '@/lib/auth/permissions';

export const metadata = { title: 'Importar associados - Biblioteca GEEF' };

export default async function ImportarAssociacoesPage() {
  const [types, canOperate] = await Promise.all([
    getBibliotecaTiposAssociacao(true),
    checkModuleAccess('pode_biblioteca_operar', ['bibliotecario']),
  ]);
  const activeTypes = types.filter((type: { ativo: boolean }) => type.ativo);
  return <div className="area-page">
    <div className="admin-page-header">
      <div><h1 className="admin-page-title">Importar associados</h1><p className="admin-page-subtitle">Vincule adesões importadas a pessoas já cadastradas no GEEF.</p></div>
      <Link href="/admin/biblioteca/associados" className="profile-form-btn profile-form-btn-secondary">Voltar aos associados</Link>
    </div>
    {canOperate
      ? <ImportarAssociacoesForm types={activeTypes.map((type: { id: string; nome: string }) => ({ id: type.id, nome: type.nome }))} />
      : <section className="area-section"><p className="text-sm-muted">A importação exige permissão de operação da Biblioteca.</p></section>}
  </div>;
}
