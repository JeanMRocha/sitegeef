import { AdminModuleGate } from '@/components/admin/admin-module-gate';

export const metadata = {
  title: 'Antecedentes Criminais - Evangelização GEEF',
};

export default function AntecedentesLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminModuleGate
      permission="pode_auditar_antecedentes"
      profiles={['administrador', 'diretoria']}
      redirectPath="/admin/evangelizacao/antecedentes"
      title="Antecedentes Criminais (Restrito)"
    >
      {children}
    </AdminModuleGate>
  );
}
