"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  PUBLIC_NAV_GROUPS,
  findActiveNavGroup,
  isMusicRoute,
  isNavLinkActive,
  type PublicNavGroup,
  type PublicNavGroupKey,
} from "@/lib/public-nav";
import {
  IconeGrupoPublico as GroupIcon,
  IconeSubpaginaPublica as SublinkIcon,
} from "@/components/site-icons";

type PopoverPos = {
  top: number;
  left: number;
  width: number;
};

export type MenuIconesProps = {
  /**
   * "hero": dentro do herói, abaixo do título/frase (Home).
   * "topo": logo abaixo do cabeçalho, para telas sem frase/subtítulo
   * (Quem Somos e demais telas migradas). Mesmo desenho, só sobe.
   */
  posicao?: "hero" | "topo";
};

/**
 * Menu único de ícones em duas linhas (cápsula de vidro + rótulo).
 * Itens, ícones de grupo e subpáginas vêm de lib/public-nav.ts (fonte
 * única). Tocar num grupo abre o popover com as subpáginas dele — é assim
 * que Credibilidade/Estatuto/Marca seguem alcançáveis sem abas de palavras.
 */
export function MenuIcones({ posicao = "hero" }: MenuIconesProps) {
  const pathname = usePathname();
  const grupoDaRota = findActiveNavGroup(pathname);
  const onMusicPath = isMusicRoute(pathname);
  const [activeGroup, setActiveGroup] = useState<PublicNavGroup | null>(null);
  const [popoverPos, setPopoverPos] = useState<PopoverPos>({ top: 0, left: 12, width: 340 });
  const navRef = useRef<HTMLElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    if (window.innerWidth >= 720) {
      setActiveGroup(null);
      return;
    }
    const navEl = navRef.current;
    if (!navEl) return;
    const rect = navEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setActiveGroup(null);
      return;
    }
    const margin = 12;
    const maxWidth = Math.min(window.innerWidth - margin * 2, 380);
    const left = Math.max(margin, (window.innerWidth - maxWidth) / 2);
    setPopoverPos({
      top: rect.bottom + 10,
      left,
      width: maxWidth,
    });
  }, []);

  function toggleGroup(group: PublicNavGroup) {
    if (activeGroup?.key === group.key) {
      setActiveGroup(null);
      return;
    }
    updatePosition();
    setActiveGroup(group);
  }

  useEffect(() => {
    if (!activeGroup) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveGroup(null);
      }
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (navRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setActiveGroup(null);
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", updatePosition, { passive: true });

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
    };
  }, [activeGroup, updatePosition]);

  return (
    <>
      <nav ref={navRef} className={`menu-icones${posicao === "topo" ? " menu-icones--topo" : ""}`} aria-label="Navegação rápida">
        {PUBLIC_NAV_GROUPS.map((group) => {
          const isOpen = activeGroup?.key === group.key;
          const isRouteActive = grupoDaRota?.key === group.key;
          return (
            <button
              key={group.key}
              type="button"
              className={`menu-icones-btn${isOpen ? " is-open" : ""}${isRouteActive ? " is-route-active" : ""}`}
              aria-expanded={isOpen}
              aria-haspopup="menu"
              aria-current={isRouteActive ? "true" : undefined}
              onClick={() => toggleGroup(group)}
            >
              <span className="menu-icones-circle" aria-hidden="true">
                <GroupIcon groupKey={group.key} />
              </span>
              <span className="menu-icones-label">{group.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {activeGroup && typeof document !== "undefined" && createPortal(
        <div
          ref={popoverRef}
          className="menu-icones-popover"
          role="menu"
          aria-label={activeGroup.label}
          style={{
            top: `${popoverPos.top}px`,
            left: `${popoverPos.left}px`,
            width: `${popoverPos.width}px`,
          }}
        >
          {activeGroup.links.map((item) => (
            <Link
              key={`${activeGroup.key}-${item.href}`}
              href={item.href}
              role="menuitem"
              className={`menu-icones-popover-item${isNavLinkActive(pathname, item.href, onMusicPath) ? " is-active" : ""}`}
              aria-current={isNavLinkActive(pathname, item.href, onMusicPath) ? "page" : undefined}
              target={item.openInNewTab ? "_blank" : undefined}
              rel={item.openInNewTab ? "noopener noreferrer" : undefined}
              onClick={() => setActiveGroup(null)}
            >
              <span className="menu-icones-popover-circle" aria-hidden="true">
                <SublinkIcon href={item.href} />
              </span>
              <span className="menu-icones-popover-label">
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
