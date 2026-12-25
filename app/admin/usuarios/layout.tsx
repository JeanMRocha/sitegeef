import { redirect } from 'next/navigation';
import { getUserPermissions } from '@/lib/auth/permissions';

export const metadata = {
  title: 'Usuários - Admin GEEF',
};

export default async function UsuariosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const permissions = await getUserPermissions();
  if (!permissions || (permissions.perfil !== 'administrador' && permissions.pode_administrar_usuarios !== true)) {
    redirect('/admin');
  }
  return children;
}
