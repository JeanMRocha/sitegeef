"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

type ShellArea = { key: string; label: string; note: string };

/**
 * Menu superior do admin (print de Jean, 27/12/2026): no celular
 * as abas são cápsulas tocáveis em faixa rolável com indicação
 * de rolagem (styles/admin-mobile.css) e a aba ativa entra na
 * tela sozinha — antes ela podia ficar cortada à direita, sem
 * sinal de que havia mais menu.
 */
export function AdminShellTabs({ items, activeKey, routes }: { items: readonly ShellArea[]; activeKey: string; routes: Record<string, string> }) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [activeKey]);

  return <nav ref={navRef} className="admin-shell-tabs" aria-label="Seções do painel">
    {items.map((item) => <Link key={item.key} href={routes[item.key]} className={`admin-shell-tab ${activeKey === item.key ? "active" : ""}`} aria-current={activeKey === item.key ? "page" : undefined} aria-label={`${item.label}: ${item.note}`} title={`${item.label}: ${item.note}`}><span className="admin-shell-tab-label">{item.label}</span></Link>)}
  </nav>;
}
