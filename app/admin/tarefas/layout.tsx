import { AdminModuleGate } from '@/components/admin/admin-module-gate';

export const metadata = {
  title: 'Tarefas Institucionais - Admin GEEF',
};

export default function TarefasLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminModuleGate
      permission="pode_gerenciar_tarefas"
      profiles={['administrador', 'diretoria']}
      redirectPath="/admin/tarefas"
      title="Tarefas Institucionais"
    >
      {children}
    </AdminModuleGate>
  );
}
