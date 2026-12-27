"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { IconeArea } from "@/components/admin/admin-menu-icones";
import { AdminContextMenu } from "@/components/admin/admin-context-menu";
import { ArrowIcon, ListIcon } from "@/components/site-icons";
import type { AdminContextItem } from "@/lib/admin-context-navigation";
import type {
  AdminShellArea,
  AdminShellAreaItem,
} from "@/lib/admin-shell-navigation";

/**
 * Menu principal do admin como aba lateral (Jean, 27/12/2026):
 * "podemos colocar o menu principal como aba lateral... ao
 * clicar fecha a barra e mostra a aba e no menu superior abre
 * os ícones semelhantes ao menu principal das páginas públicas".
 *
 * Celular: aba fina na borda com os ícones dos grupos de
 * trabalho (Sistema foi para o perfil); tocar expande com
 * rótulos sobre o conteúdo (véu, fecha ao tocar fora/Esc);
 * escolher um grupo fecha a barra e o submenu abre em ícones
 * no topo. Desktop: lateral aberta fixa, recolhível para a
 * aba de ícones; submenu no topo nos dois casos, sem duplicar
 * navegação. Logo e avatar seguem no topo, menus diferentes.
 *
 * Sem JS os ícones são links para a home de cada grupo e o
 * submenu da área atual já vem renderizado: a navegação
 * continua alcançável.
 */

export type AdminMenuLateralProps = {
  area: AdminShellArea;
  areas: readonly AdminShellAreaItem[];
  routes: Record<string, string>;
  submenus: Partial<Record<AdminShellArea, readonly AdminContextItem[]>>;
  /** Submenu aninhado (músicas) quando a rota está nele. */
  submenuAninhado?: readonly AdminContextItem[] | null;
  pathname: string;
  searchParams: { get(name: string): string | null };
};

export function AdminMenuLateral({
  area,
  areas,
  routes,
  submenus,
  submenuAninhado,
  pathname,
  searchParams,
}: AdminMenuLateralProps) {
  const [expandida, setExpandida] = useState(false);
  const [recolhida, setRecolhida] = useState(false);
  const [selecionada, setSelecionada] = useState<AdminShellArea | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Trocar de rota fecha a barra e volta o submenu para a área.
  useEffect(() => {
    setExpandida(false);
    setSelecionada(null);
  }, [pathname]);

  useEffect(() => {
    if (!expandida) return;
    function fechar(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setExpandida(false);
      toggleRef.current?.focus();
    }
    document.addEventListener("keydown", fechar);
    return () => document.removeEventListener("keydown", fechar);
  }, [expandida]);

  const areaSubmenu = selecionada ?? area;
  const itensSubmenu = submenus[areaSubmenu];
  const rotuloSubmenu = areas.find((item) => item.key === areaSubmenu)?.label;

  function escolherGrupo(item: AdminShellAreaItem, event: React.MouseEvent) {
    // Grupo sem submenu (Painel) navega direto pelo link.
    if ((submenus[item.key]?.length ?? 0) === 0) return;
    event.preventDefault();
    setSelecionada(item.key);
    setExpandida(false);
    toggleRef.current?.focus();
  }

  return (
    <>
      {expandida && (
        <button
          type="button"
          className="admin-lateral-veu"
          aria-label="Fechar menu"
          onClick={() => setExpandida(false)}
        />
      )}
      <nav
        ref={navRef}
        className={`admin-lateral${expandida ? " is-expandida" : ""}${recolhida ? " is-recolhida" : ""}`}
        aria-label="Seções do painel"
      >
        <button
          ref={toggleRef}
          type="button"
          className="admin-lateral-toggle"
          aria-expanded={expandida}
          aria-label={expandida ? "Fechar menu" : "Abrir menu"}
          onClick={() => {
            setExpandida((valor) => !valor);
            setRecolhida((valor) => (expandida ? valor : false));
          }}
        >
          <span className="admin-lateral-capsula" aria-hidden="true">
            {expandida ? <ArrowIcon /> : <ListIcon />}
          </span>
          <span className="admin-lateral-rotulo">Menu</span>
        </button>

        {areas.map((item) => {
          const ativo = area === item.key;
          const escolhida = areaSubmenu === item.key;
          return (
            <Link
              key={item.key}
              href={routes[item.key]}
              className={`admin-lateral-item${ativo ? " is-route-active" : ""}${escolhida ? " is-open" : ""}`}
              aria-current={ativo ? "true" : undefined}
              aria-label={`${item.label}: ${item.note}`}
              title={`${item.label}: ${item.note}`}
              onClick={(event) => escolherGrupo(item, event)}
            >
              <span className="admin-lateral-capsula" aria-hidden="true">
                <IconeArea area={item.key} />
              </span>
              <span className="admin-lateral-rotulo">
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          className="admin-lateral-recolher"
          aria-expanded={!recolhida}
          aria-label={recolhida ? "Expandir menu lateral" : "Recolher menu lateral"}
          onClick={() => setRecolhida((valor) => !valor)}
        >
          <span className="admin-lateral-capsula" aria-hidden="true">
            <ArrowIcon />
          </span>
          <span className="admin-lateral-rotulo">Recolher</span>
        </button>
      </nav>

      {itensSubmenu && itensSubmenu.length > 0 && (
        <AdminContextMenu
          items={itensSubmenu}
          pathname={pathname}
          searchParams={searchParams}
          label={`Submenu de ${rotuloSubmenu ?? areaSubmenu}`}
        />
      )}
      {submenuAninhado && areaSubmenu === area && (
        <AdminContextMenu
          items={submenuAninhado}
          pathname={pathname}
          searchParams={searchParams}
          nested
          label="Submenu de músicas"
        />
      )}
    </>
  );
}
