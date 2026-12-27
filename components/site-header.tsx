"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { site } from "@/lib/site-data";
import { type Locale } from "@/lib/multilingual";
import {
  PUBLIC_NAV_GROUPS,
  findActiveNavGroup,
  isMusicRoute,
  isNavLinkActive,
  type PublicNavLink,
} from "@/lib/public-nav";
import { SiteHeaderActions } from "@/components/site-header-actions";
import {
  resolverEstadoCabecalho,
  rotaTemCabecalhoSobreFoto,
  type EstadoCabecalho,
} from "@/lib/site-header-overlay";
import { rotaUsaMenuIcones } from "@/lib/menu-icones";

type SiteHeaderProps = {
  locale: Locale;
  userEmail: string | null;
  nomeCompleto: string | null;
  avatarUrl: string | null;
  hasAdminAccess: boolean;
};

export function SiteHeader({
  locale,
  userEmail,
  nomeCompleto,
  avatarUrl,
  hasAdminAccess,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const sobreFoto = rotaTemCabecalhoSobreFoto(pathname);
  const [estado, setEstado] = useState<EstadoCabecalho>(() =>
    resolverEstadoCabecalho({ pathname, scrollY: 0, menuAberto: false }),
  );

  const onMusicPath = isMusicRoute(pathname);
  const routeGroup = findActiveNavGroup(pathname);

  const musicLinks: PublicNavLink[] = [
    { href: "/reuniao-publica", label: "Reunião", shortLabel: "Reunião" },
    { href: "/reuniao-publica/musicas", label: "Músicas", shortLabel: "Músicas" },
    { href: "/reuniao-publica/musicas/passes", label: "Passes", shortLabel: "Passes" },
  ];

  // Tela migrada para o menu de ícones não tem abas de palavras
  // (decisão de Jean, 26/12/2026): subpáginas ficam no popover do grupo.
  const contextTabs: PublicNavLink[] = rotaUsaMenuIcones(pathname)
    ? []
    : onMusicPath
      ? musicLinks
      : routeGroup
        ? [{ href: "/", label: "Início", shortLabel: "Início" }, ...routeGroup.links]
        : pathname === "/contato" || pathname.startsWith("/contato/")
          ? [
              { href: "/", label: "Início", shortLabel: "Início" },
              { href: "/contato", label: "Contato", shortLabel: "Contato" },
            ]
          : pathname !== "/"
            ? [
                { href: "/", label: "Início", shortLabel: "Início" },
                { href: "/quem-somos", label: "A Casa", shortLabel: "A Casa" },
                { href: "/reuniao-publica", label: "Reunião", shortLabel: "Reunião" },
                { href: "/biblioteca/livros", label: "Biblioteca", shortLabel: "Livros" },
                { href: "/noticias", label: "Notícias", shortLabel: "Notícias" },
              ]
            : [];

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleGroupMouseEnter(key: string) {
    clearCloseTimer();
    setOpenGroup(key);
  }

  function handleGroupMouseLeave() {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenGroup(null);
    }, 140);
  }

  useEffect(() => {
    setOpenGroup(null);
    setEstado(
      resolverEstadoCabecalho({
        pathname,
        scrollY: typeof window === "undefined" ? 0 : window.scrollY,
        menuAberto: false,
      }),
    );
  }, [pathname]);

  // Só nas rotas opt-in: fundo entra ao rolar, sem custo nas demais telas.
  useEffect(() => {
    if (!sobreFoto) return;
    let raf = 0;
    function atualizar() {
      raf = 0;
      setEstado((anterior) =>
        resolverEstadoCabecalho({
          pathname,
          scrollY: window.scrollY,
          menuAberto: false,
          estadoAnterior: anterior,
        }),
      );
    }
    function aoRolar() {
      if (!raf) raf = window.requestAnimationFrame(atualizar);
    }
    atualizar();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [pathname, sobreFoto]);

  // Menu aberto sustenta o fundo; fora do opt-in, estado é "sem-foto".
  const estadoExibido: EstadoCabecalho =
    sobreFoto && openGroup !== null ? "rolado" : estado;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenGroup(null);
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenGroup(null);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      clearCloseTimer();
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  if (pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <header
      ref={headerRef}
      className={`site-header${sobreFoto ? " site-header--overlay" : ""}${
        estadoExibido === "sobre-foto" ? " is-over-photo" : ""
      }${estadoExibido === "rolado" ? " is-scrolled" : ""}`}
      data-header-state={estadoExibido}
    >
      <div className="site-header-row">
        <Link href="/" className="site-header-brand" aria-label={site.name}>
          <span className="site-header-brand-logo">
            <Image
              src="/brand/logo-oficial-transparent-web.png"
              alt="GEEF - Grupo Espírita Elias Francis"
              width={360}
              height={156}
              decoding="async"
              priority
            />
          </span>
        </Link>

        <nav className="site-nav-primary" aria-label="Navegação principal">
          <Link
            href="/"
            className={`site-nav-link${pathname === "/" ? " is-active" : ""}`}
            aria-current={pathname === "/" ? "page" : undefined}
          >
            Início
          </Link>

          {PUBLIC_NAV_GROUPS.map((group) => {
            const isOpen = openGroup === group.key;
            const isRouteActive = routeGroup?.key === group.key;
            return (
              <div
                key={group.key}
                className={`site-nav-group${isOpen ? " is-open" : ""}${isRouteActive ? " is-active" : ""}`}
                onMouseEnter={() => handleGroupMouseEnter(group.key)}
                onMouseLeave={handleGroupMouseLeave}
              >
                <Link
                  href={group.href}
                  className={`site-nav-group-trigger site-nav-group-trigger-link${isRouteActive ? " is-active" : ""}`}
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  aria-current={isRouteActive ? "page" : undefined}
                  onClick={() => setOpenGroup(null)}
                >
                  <span className="site-nav-group-label-full">{group.shortLabel}</span>
                  <svg
                    className={`site-nav-chevron${isOpen ? " is-rotated" : ""}`}
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2.5 4.5L6 8L9.5 4.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Link>

                {isOpen && (
                  <div className="site-nav-group-dropdown" role="menu" aria-label={group.label}>
                    {group.links.map((item) => (
                      <Link
                        key={`${group.key}-${item.href}`}
                        href={item.href}
                        role="menuitem"
                        className={`site-nav-dropdown-item${isNavLinkActive(pathname, item.href, onMusicPath) ? " is-active" : ""}`}
                        aria-current={isNavLinkActive(pathname, item.href, onMusicPath) ? "page" : undefined}
                        target={item.openInNewTab ? "_blank" : undefined}
                        rel={item.openInNewTab ? "noopener noreferrer" : undefined}
                        onClick={() => setOpenGroup(null)}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <Link
            href="/contato"
            className={`site-nav-link${pathname === "/contato" || pathname.startsWith("/contato/") ? " is-active" : ""}`}
            aria-current={pathname === "/contato" || pathname.startsWith("/contato/") ? "page" : undefined}
          >
            Contato
          </Link>
        </nav>

        <div className="site-header-end">
          <SiteHeaderActions
            locale={locale}
            userEmail={userEmail}
            nomeCompleto={nomeCompleto}
            avatarUrl={avatarUrl}
            hasAdminAccess={hasAdminAccess}
          />
        </div>
      </div>

      {contextTabs.length > 0 && (
        <nav
          className={`site-context-tabs${onMusicPath ? " site-context-tabs--always" : ""}`}
          aria-label="Navegação da seção"
        >
          {contextTabs.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : isNavLinkActive(pathname, item.href, onMusicPath);
            return (
              <Link
                key={`ctx-${item.href}`}
                href={item.href}
                className={`site-context-tab${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {item.shortLabel ?? item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
