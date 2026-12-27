'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAdminShellArea } from '@/components/admin/use-admin-shell-area';
import { AdminUserMenu } from '@/components/admin/admin-user-menu';
import { AdminMenuLateral } from '@/components/admin/admin-menu-lateral';
import type { Locale } from '@/lib/multilingual';
import { musicContextMenuItems } from '@/lib/admin-music-navigation';
import { contextMenus } from '@/lib/admin-context-navigation';
import { ADMIN_SHELL_LATERAL_AREAS } from '@/lib/admin-shell-navigation';

interface AdminHeaderProps {
  locale: Locale;
  user: {
    email?: string;
    fullName?: string;
    avatarUrl?: string;
  };
}

/**
 * Topo do admin (Jean, 27/12/2026): logo e avatar ficam, menus
 * diferentes — o ícone do GEEF leva à home administrativa e o
 * perfil tem seus próprios botões (com as opções de sistema
 * dentro, para reduzir o menu). O menu principal é a aba
 * lateral; o submenu do grupo abre em ícones no topo.
 */
export function AdminHeader({ locale, user }: AdminHeaderProps) {
  const displayName = user.fullName || user.email || 'Usuário';
  const { area, areas, routes } = useAdminShellArea();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isMusicContext = area === 'reuniao-publica' && pathname.startsWith('/admin/reuniao-publica/musica');
  const titulo = areas.find((item) => item.key === area)?.label ?? 'Painel';

  return (
    <div className="admin-header-shell">
      <header className="admin-header">
        <Link href="/admin/painel" className="admin-brand" aria-label="GEEF — home administrativa">
          <Image
            className="admin-brand-logo"
            src="/brand/logo-oficial-transparent-web.png"
            alt="GEEF"
            width={360}
            height={156}
            priority
          />
        </Link>

        <div className="admin-header-middle">
          <strong className="admin-header-titulo">{titulo}</strong>
        </div>

        <div className="admin-header-right">
          <AdminUserMenu locale={locale} email={user.email} fullName={displayName} avatarUrl={user.avatarUrl} />
        </div>
      </header>

      <AdminMenuLateral
        area={area}
        areas={ADMIN_SHELL_LATERAL_AREAS}
        routes={routes}
        submenus={contextMenus}
        submenuAninhado={isMusicContext ? musicContextMenuItems : null}
        pathname={pathname}
        searchParams={searchParams}
      />
    </div>
  );
}
