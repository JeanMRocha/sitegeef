import { redirect } from 'next/navigation';
import { getUserPermissionsComSessao, type PermissionFlag } from '@/lib/auth/permissions';
import { AccessDenied } from '@/components/admin/access-denied';
import { SessaoTransitoria } from '@/components/admin/sessao-transitoria';

type AdminModuleGateProps = {
  children: React.ReactNode;
  permission?: PermissionFlag;
  allowedPermissions?: PermissionFlag[];
  profiles?: string[];
  adminOnly?: boolean;
  redirectPath: string;
  title: string;
  message?: string;
};

export async function AdminModuleGate({
  children,
  permission,
  allowedPermissions,
  profiles,
  adminOnly = false,
  redirectPath,
  title,
  message = 'Acesso negado',
}: AdminModuleGateProps) {
  // Sessão da fonte única por requisição, mesma classificação
  // do layout (print de Jean 27/12/2026): falha transitória ao
  // confirmar a sessão mostra tentar de novo — nunca pede
  // login para quem já está logado. Só sem sessão vai ao login.
  const { permissions, sessao } = await getUserPermissionsComSessao();

  if (sessao.tipo === 'transitorio') {
    return <SessaoTransitoria href={redirectPath} />;
  }

  if (!permissions) {
    redirect(`/login?next=${encodeURIComponent(redirectPath)}`);
  }

  if (permissions.perfil === 'administrador') {
    return children;
  }

  if (adminOnly) {
    return <AccessDenied title={title} message={message} />;
  }

  if (profiles?.length && profiles.includes(permissions.perfil)) {
    return children;
  }

  if ((permission && permissions[permission]) || allowedPermissions?.some((item) => permissions[item])) {
    return children;
  }

  return <AccessDenied title={title} message={message} />;
}
