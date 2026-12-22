import { AdminModuleGate } from '@/components/admin/admin-module-gate';

export const metadata = {
  title: 'Biblioteca - Admin GEEF',
};

export default function BibliotecaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminModuleGate
      permission="pode_biblioteca_consultar"
      profiles={['bibliotecario']}
      redirectPath="/admin/biblioteca"
      title="Biblioteca"
    >
      {children}
    </AdminModuleGate>
  );
}
