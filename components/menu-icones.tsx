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

type PopoverPos = {
  top: number;
  left: number;
  width: number;
};

function GroupIcon({ groupKey }: { groupKey: PublicNavGroupKey }) {
  switch (groupKey) {
    case "quem-somos":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </svg>
      );
    case "oferecemos":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20.5s-7-4.4-9-8.6A5.3 5.3 0 0 1 12 6.5a5.3 5.3 0 0 1 9 5.4c-2 4.2-9 8.6-9 8.6Z" />
        </svg>
      );
    case "reuniao-publica":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      );
    case "biblioteca":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      );
    case "participe":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m12 3 2.3 4.9 5.4.7-3.9 3.8.9 5.4L12 15.2l-4.7 2.6.9-5.4-3.9-3.8 5.4-.7L12 3Z" />
        </svg>
      );
  }
}

function SublinkIcon({ href }: { href: string }) {
  const props = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  if (href === "/quem-somos") {
    return (
      <svg {...props}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
        <path d="M16 11.5a3 3 0 1 0 0-6M18 20a5 5 0 0 0-3-4.6" />
      </svg>
    );
  }
  if (href === "/institucional") {
    return (
      <svg {...props}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  if (href === "/estatuto-e-regras") {
    return (
      <svg {...props}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </svg>
    );
  }
  if (href === "/identidade-visual") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="9" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (href === "/atividades" || href === "/reuniao-publica/escalas") {
    return (
      <svg {...props}>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </svg>
    );
  }
  if (href === "/evangelizacao") {
    return (
      <svg {...props}>
        <circle cx="12" cy="7" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    );
  }
  if (href === "/atendimento-fraterno" || href === "/participe/doacoes") {
    return (
      <svg {...props}>
        <path d="M12 20.5s-7-4.4-9-8.6A5.3 5.3 0 0 1 12 6.5a5.3 5.3 0 0 1 9 5.4c-2 4.2-9 8.6-9 8.6Z" />
      </svg>
    );
  }
  if (href === "/estudos" || href === "/biblioteca/livros" || href === "/reuniao-publica/leitura") {
    return (
      <svg {...props}>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </svg>
    );
  }
  if (href === "/evangelho-no-lar" || href === "/reuniao-publica") {
    return (
      <svg {...props}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      </svg>
    );
  }
  if (href === "/reuniao-publica/programacao") {
    return (
      <svg {...props}>
        <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
      </svg>
    );
  }
  if (href === "/reuniao-publica/musicas") {
    return (
      <svg {...props}>
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
    );
  }
  if (href === "/reuniao-publica/avisos") {
    return (
      <svg {...props}>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
    );
  }
  if (href === "/reuniao-publica/live") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
        <path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4" />
        <path d="M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2" />
      </svg>
    );
  }
  if (href === "/biblioteca/leitor") {
    return (
      <svg {...props}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    );
  }
  if (href === "/noticias") {
    return (
      <svg {...props}>
        <path d="M4 4h14v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Z" />
        <path d="M18 8h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4M8 9h6M8 13h6M8 17h4" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="m12 3 2.3 4.9 5.4.7-3.9 3.8.9 5.4L12 15.2l-4.7 2.6.9-5.4-3.9-3.8 5.4-.7L12 3Z" />
    </svg>
  );
}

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
