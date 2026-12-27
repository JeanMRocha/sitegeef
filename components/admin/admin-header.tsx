'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAdminShellArea } from '@/components/admin/use-admin-shell-area';
import { AdminUserMenu } from '@/components/admin/admin-user-menu';
import { AdminBotaoMenu, AdminMenuLateral } from '@/components/admin/admin-menu-lateral';
import { useCallback, useState } from 'react';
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
 * Topo do admin (Jean, 27/12/2026): botão Menu (gaveta no
 * celular), logo e avatar — menus diferentes: o ícone do GEEF
 * leva à home administrativa e o perfil é só conta. O menu
 * principal é a lateral (escondida no celular, fixa no
 * desktop); o topo mostra só o contexto atual que cabe.
 */
export function AdminHeader({ locale, user }: AdminHeaderProps) {
  const displayName = user.fullName || user.email || 'Usuário';
  const { area, areas, routes } = useAdminShellArea();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isMusicContext = area === 'reuniao-publica' && pathname.startsWith('/admin/reuniao-publica/musica');
  const titulo = areas.find((item) => item.key === area)?.label ?? 'Painel';
  const [gavetaAberta, setGavetaAberta] = useState(false);
  const onGavetaChange = useCallback((aberta: boolean) => {
    setGavetaAberta(aberta);
  }, []);

  return (
    <div className="admin-header-shell">
      <header className="admin-header">
        <AdminBotaoMenu
          aberta={gavetaAberta}
          onToggle={() => setGavetaAberta((valor) => !valor)}
        />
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
        gavetaAberta={gavetaAberta}
        onGavetaChange={onGavetaChange}
      />
    </div>
  );
}
