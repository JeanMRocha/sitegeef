"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { site } from "@/lib/site-data";
import { getLocalizedNavItems, type Locale } from "@/lib/multilingual";
import { SiteHeaderActions } from "@/components/site-header-actions";

type SiteHeaderProps = {
  locale: Locale;
  userEmail: string | null;
  nomeCompleto: string | null;
  avatarUrl: string | null;
  hasAdminAccess: boolean;
};

type NavLinkItem = {
  href: string;
  label: string;
  openInNewTab?: boolean;
};

type NavGroup = {
  key: string;
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  links: NavLinkItem[];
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

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [mobileExpandedGroup, setMobileExpandedGroup] = useState<string | null>(null);

  const primaryLinks = getLocalizedNavItems(locale).filter((item) => item.primary);
  const navGroups: NavGroup[] = [
    {
      key: "quem-somos",
      href: "/quem-somos",
      label: "Quem somos",
      shortLabel: "Quem somos",
      description: "História, missão, estatuto e compromissos da casa.",
      links: primaryLinks
        .filter((item) => item.href === "/quem-somos")
        .concat([
          { href: "/institucional", label: "Credibilidade e filiações" },
          { href: "/estatuto-e-regras", label: "Estatuto e Regras" },
          { href: "/identidade-visual", label: "Identidade visual" },
        ]),
    },
    {
      key: "oferecemos",
      href: "/atividades",
      label: "O que oferecemos",
      shortLabel: "Oferecemos",
      description: "Atividades, acolhimento, estudos e formação fraterna.",
      links: primaryLinks
        .filter((item) => ["/atividades", "/evangelizacao", "/atendimento-fraterno"].includes(item.href))
        .concat([
          { href: "/estudos", label: "Estudos" },
          { href: "/evangelho-no-lar", label: "Evangelho no Lar" },
        ]),
    },
    {
      key: "reuniao-publica",
      href: "/reuniao-publica",
      label: "Reunião pública",
      shortLabel: "Reunião",
      description: "Programação, músicas, leituras, escalas e transmissão.",
      links: [
        { href: "/reuniao-publica", label: "Visão geral" },
        { href: "/reuniao-publica/programacao", label: "Programação" },
        { href: "/reuniao-publica/musicas", label: "Músicas" },
        { href: "/reuniao-publica/avisos", label: "Avisos" },
        { href: "/reuniao-publica/leitura", label: "Leituras" },
        { href: "/reuniao-publica/escalas", label: "Escalas" },
        { href: "/reuniao-publica/live", label: "Ao vivo" },
      ],
    },
    {
      key: "biblioteca",
      href: "/biblioteca",
      label: "Biblioteca",
      shortLabel: "Biblioteca",
      description: "Acervo de livros e área do leitor do GEEF.",
      links: [
        { href: "/biblioteca/livros", label: "Catálogo de livros" },
        { href: "/biblioteca/leitor", label: "Área do leitor" },
      ],
    },
    {
      key: "participe",
      href: "/participe",
      label: "Participe",
      shortLabel: "Participe",
      description: "Formas de apoio, voluntariado, notícias e eventos.",
      links: [
        { href: "/participe/voluntariado", label: "Voluntariado" },
        { href: "/participe/doacoes", label: "Doações" },
        { href: "/noticias", label: "Notícias e Eventos" },
      ],
    },
  ];

  const musicLinks: NavLinkItem[] = [
    { href: "/reuniao-publica", label: "← Reunião pública" },
    { href: "/reuniao-publica/musicas", label: "Músicas" },
    { href: "/reuniao-publica/musicas/passes", label: "Passes" },
  ];

  const isMusicPath =
    pathname === "/reuniao-publica/musicas" ||
    pathname.startsWith("/reuniao-publica/musicas/") ||
    pathname === "/musicas" ||
    pathname.startsWith("/musicas/");

  const routeGroup =
    navGroups.find((group) => pathname === group.href) ??
    navGroups.find((group) =>
      group.links.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)),
    );

  const isLinkActive = (href: string) => {
    if (isMusicPath && href === "/reuniao-publica") return false;
    if (href === "/reuniao-publica") return pathname === href;
    if (isMusicPath && (href === "/reuniao-publica/musicas" || href === "/musicas")) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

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
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenGroup(null);
        setMobileMenuOpen(false);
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
    <header ref={headerRef} className="site-header">
      <div className="site-header-row">
        <Link href="/" className="site-header-brand" aria-label={site.name}>
          <span className="site-header-brand-logo">
            <Image
              src="/brand/logo-oficial-transparent.png"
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

          {navGroups.map((group) => {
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
                    <div className="site-nav-group-dropdown-head">
                      <Link
                        href={group.href}
                        className="site-nav-group-dropdown-title"
                        onClick={() => setOpenGroup(null)}
                      >
                        {group.label}
                        <span aria-hidden="true"> →</span>
                      </Link>
                      <p>{group.description}</p>
                    </div>
                    <div className="site-nav-group-dropdown-links">
                      {group.links.map((item) => (
                        <Link
                          key={`${group.key}-${item.href}`}
                          href={item.href}
                          role="menuitem"
                          className={`site-nav-dropdown-item${isLinkActive(item.href) ? " is-active" : ""}`}
                          aria-current={isLinkActive(item.href) ? "page" : undefined}
                          target={item.openInNewTab ? "_blank" : undefined}
                          rel={item.openInNewTab ? "noopener noreferrer" : undefined}
                          onClick={() => setOpenGroup(null)}
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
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

          <button
            type="button"
            className="site-mobile-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls="site-mobile-navigation"
            aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <span aria-hidden="true">{mobileMenuOpen ? "×" : "☰"}</span>
          </button>
        </div>
      </div>

      {isMusicPath && !mobileMenuOpen && (
        <nav className="site-context-navigation site-context-navigation--music" aria-label="Navegação de músicas">
          <div className="site-context-navigation-links">
            {musicLinks.map((item) => (
              <Link
                key={`music-${item.href}`}
                href={item.href}
                className={`site-context-navigation-link${isLinkActive(item.href) ? " is-active" : ""}`}
                aria-current={isLinkActive(item.href) ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {mobileMenuOpen && (
        <nav id="site-mobile-navigation" className="site-mobile-navigation" aria-label="Navegação mobile">
          <Link
            href="/"
            className={`site-mobile-direct-link${pathname === "/" ? " is-active" : ""}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            Início
          </Link>

          {navGroups.map((group) => {
            const isExpanded = mobileExpandedGroup === group.key;
            return (
              <div key={group.key} className="site-mobile-nav-group">
                <button
                  type="button"
                  className="site-mobile-nav-group-trigger"
                  aria-expanded={isExpanded}
                  onClick={() => setMobileExpandedGroup(isExpanded ? null : group.key)}
                >
                  <span>{group.label}</span>
                  <span className={`site-nav-chevron${isExpanded ? " is-rotated" : ""}`} aria-hidden="true">▾</span>
                </button>
                {isExpanded && (
                  <div className="site-mobile-nav-sublinks">
                    {group.links.map((item) => (
                      <Link
                        key={`${group.key}-mobile-${item.href}`}
                        href={item.href}
                        className={`site-nav-dropdown-item${isLinkActive(item.href) ? " is-active" : ""}`}
                        aria-current={isLinkActive(item.href) ? "page" : undefined}
                        target={item.openInNewTab ? "_blank" : undefined}
                        rel={item.openInNewTab ? "noopener noreferrer" : undefined}
                        onClick={() => setMobileMenuOpen(false)}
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
            className={`site-mobile-direct-link${pathname === "/contato" || pathname.startsWith("/contato/") ? " is-active" : ""}`}
            aria-current={pathname === "/contato" || pathname.startsWith("/contato/") ? "page" : undefined}
            onClick={() => setMobileMenuOpen(false)}
          >
            Contato
          </Link>
        </nav>
      )}
    </header>
  );
}
