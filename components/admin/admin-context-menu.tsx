"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { IconeItem } from "@/components/admin/admin-menu-icones";
import {
  isAdminContextItemActive,
  type AdminContextItem,
} from "@/lib/admin-context-navigation";

/**
 * Submenu do admin em ícones no topo (Jean, 27/12/2026): ao
 * escolher um grupo na aba lateral, o submenu abre aqui,
 * semelhante ao menu principal das páginas públicas — cápsula
 * de vidro + rótulo, item ativo aceso, faixa que puxa para o
 * lado quando não cabe. Ícones do registro único, sem emoji.
 */
export function AdminContextMenu({
  items,
  pathname,
  searchParams,
  nested = false,
  label,
  onMais,
}: {
  items: readonly AdminContextItem[];
  pathname: string;
  searchParams: { get(name: string): string | null };
  nested?: boolean;
  label: string;
  /** Abre a gaveta lateral no grupo, onde ficam todos os itens. */
  onMais?: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav
      ref={navRef}
      className={`admin-context-menu${nested ? " admin-context-menu--nested" : ""}`}
      aria-label={label}
    >
      {items.map((item) => {
        const isActive = isAdminContextItemActive(item, pathname, searchParams);
        return (
          <Link
            key={`${item.label}-${item.href}`}
            href={item.href}
            className={`admin-context-menu-item${isActive ? " active" : ""}`}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="admin-context-menu-capsula" aria-hidden="true">
              <IconeItem label={item.label} />
            </span>
            <span className="admin-context-menu-rotulo">{item.label}</span>
          </Link>
        );
      })}
      {onMais && (
        <button
          type="button"
          className="admin-context-menu-item admin-context-menu-mais"
          aria-label="Mais itens deste grupo, na gaveta lateral"
          onClick={onMais}
        >
          <span className="admin-context-menu-capsula" aria-hidden="true">
            <IconeItem label="Mais" />
          </span>
          <span className="admin-context-menu-rotulo">Mais</span>
        </button>
      )}
    </nav>
  );
}
