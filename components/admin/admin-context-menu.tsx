"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { isAdminContextItemActive, type AdminContextItem } from "@/lib/admin-context-navigation";

/**
 * Menu de contexto do admin: mesma faixa rolável do menu
 * superior no celular, com o item ativo trazido para a tela
 * (antes podia ficar cortado sem indicação de rolagem).
 */
export function AdminContextMenu({ items, pathname, searchParams, nested = false, label }: { items: readonly AdminContextItem[]; pathname: string; searchParams: { get(name: string): string | null }; nested?: boolean; label: string }) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return <nav ref={navRef} className={`admin-context-menu${nested ? " admin-context-menu--nested" : ""}`} aria-label={label}>
    {items.map((item) => {
      const isActive = isAdminContextItemActive(item, pathname, searchParams);
      return <Link key={item.label} href={item.href} className={`admin-context-menu-item ${isActive ? "active" : ""}`} aria-current={isActive ? "page" : undefined}>{item.label}</Link>;
    })}
  </nav>;
}
