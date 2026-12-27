"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { IconeArea, IconeItem } from "@/components/admin/admin-menu-icones";
import { AdminContextMenu } from "@/components/admin/admin-context-menu";
import { ArrowIcon, ListIcon } from "@/components/site-icons";
import {
  isAdminContextItemActive,
  itensDoTopo,
  type AdminContextItem,
} from "@/lib/admin-context-navigation";
import type {
  AdminShellArea,
  AdminShellAreaItem,
} from "@/lib/admin-shell-navigation";

/**
 * Menu principal do admin (Jean, 27/12/2026, redistribuição):
 * a lateral é o menu de verdade, com mais grupos (Biblioteca,
 * Financeiro e Sistema próprios). No celular ela fica
 * ESCONDIDA — gaveta que abre pelo botão Menu no topo, sobre o
 * conteúdo, e fecha ao escolher, tocar fora ou Esc; o conteúdo
 * tem a largura inteira (print: "menu lateral sempre exposto").
 * Na gaveta, cada grupo abre seus itens; escolher navega e
 * fecha. O topo mostra só o contexto atual, no máximo 5 itens
 * frequentes (botão "Mais" abre a gaveta no grupo); Painel não
 * tem submenu. Desktop: lateral aberta fixa, recolhível.
 * Logo e avatar seguem no topo; perfil é só conta.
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
  /** Gaveta do celular, controlada pelo botão Menu do topo. */
  gavetaAberta: boolean;
  onGavetaChange: (aberta: boolean) => void;
};

export function AdminMenuLateral({
  area,
  areas,
  routes,
  submenus,
  submenuAninhado,
  pathname,
  searchParams,
  gavetaAberta,
  onGavetaChange,
}: AdminMenuLateralProps) {
  const [recolhida, setRecolhida] = useState(false);
  const [grupoAberto, setGrupoAberto] = useState<AdminShellArea | null>(null);
  const fecharRef = useRef<HTMLButtonElement>(null);

  // Trocar de rota fecha a gaveta e volta o grupo para a área.
  useEffect(() => {
    onGavetaChange(false);
    setGrupoAberto(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!gavetaAberta) return;
    fecharRef.current?.focus();
    function fechar(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      onGavetaChange(false);
    }
    document.addEventListener("keydown", fechar);
    return () => document.removeEventListener("keydown", fechar);
  }, [gavetaAberta, onGavetaChange]);

  const grupoItens = grupoAberto ?? area;
  const itensGrupo = submenus[area];
  const indiceAtivo =
    itensGrupo?.findIndex((item) =>
      isAdminContextItemActive(item, pathname, searchParams),
    ) ?? -1;
  // Topo só com o contexto atual que cabe; Painel sem submenu.
  const itensTopo =
    area === "painel" || !itensGrupo
      ? []
      : itensDoTopo(itensGrupo, indiceAtivo);
  const temMais = (itensGrupo?.length ?? 0) > itensTopo.length;
  const rotuloArea = areas.find((item) => item.key === area)?.label;

  function escolherGrupo(item: AdminShellAreaItem, event: React.MouseEvent) {
    // Grupo sem submenu (Painel) navega direto pelo link.
    if ((submenus[item.key]?.length ?? 0) === 0) return;
    event.preventDefault();
    setGrupoAberto((atual) => (atual === item.key ? null : item.key));
  }

  return (
    <>
      {gavetaAberta && (
        <button
          type="button"
          className="admin-lateral-veu"
          aria-label="Fechar menu"
          onClick={() => onGavetaChange(false)}
        />
      )}
      <nav
        className={`admin-lateral${gavetaAberta ? " is-expandida" : ""}${recolhida ? " is-recolhida" : ""}`}
        aria-label="Seções do painel"
      >
        <button
          ref={fecharRef}
          type="button"
          className="admin-lateral-fechar"
          aria-label="Fechar menu"
          onClick={() => onGavetaChange(false)}
        >
          <span className="admin-lateral-capsula" aria-hidden="true">
            <ArrowIcon size={20} />
          </span>
          <span className="admin-lateral-rotulo">Fechar</span>
        </button>

        {areas.map((item) => {
          const ativo = area === item.key;
          const aberto = grupoItens === item.key;
          const itens = submenus[item.key];
          return (
            <div key={item.key} className="admin-lateral-grupo">
              <Link
                href={routes[item.key]}
                className={`admin-lateral-item${ativo ? " is-route-active" : ""}${aberto ? " is-open" : ""}`}
                aria-current={ativo ? "true" : undefined}
                aria-expanded={itens?.length ? aberto : undefined}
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
              {aberto && itens && itens.length > 0 && (
                <div className="admin-lateral-itens">
                  {itens.map((sub) => {
                    const subAtivo = isAdminContextItemActive(
                      sub,
                      pathname,
                      searchParams,
                    );
                    return (
                      <Link
                        key={`${sub.label}-${sub.href}`}
                        href={sub.href}
                        className={`admin-lateral-subitem${subAtivo ? " is-active" : ""}`}
                        aria-current={subAtivo ? "page" : undefined}
                        onClick={() => onGavetaChange(false)}
                      >
                        <span
                          className="admin-lateral-subitem-icone"
                          aria-hidden="true"
                        >
                          <IconeItem label={sub.label} />
                        </span>
                        <span>{sub.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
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
            <ArrowIcon size={20} />
          </span>
          <span className="admin-lateral-rotulo">Recolher</span>
        </button>
      </nav>

      {/* Sem JS a gaveta não abre: a lateral volta a ser faixa
          visível e os grupos seguem alcançáveis pelos links. */}
      <noscript>
        <style>{`@media (max-width: 1023px){.admin-lateral{transform:none;visibility:visible;position:static;width:auto}.admin-layout{padding-left:0}}`}</style>
      </noscript>

      {itensTopo.length > 0 && (
        <AdminContextMenu
          items={itensTopo}
          pathname={pathname}
          searchParams={searchParams}
          label={`Submenu de ${rotuloArea ?? area}`}
          onMais={
            temMais
              ? () => {
                  setGrupoAberto(area);
                  onGavetaChange(true);
                }
              : undefined
          }
        />
      )}
      {submenuAninhado && area === "reuniao-publica" && (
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

export function AdminBotaoMenu({
  aberta,
  onToggle,
}: {
  aberta: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="admin-botao-menu"
      aria-expanded={aberta}
      aria-label={aberta ? "Fechar menu" : "Abrir menu"}
      onClick={onToggle}
    >
      <ListIcon size={20} />
    </button>
  );
}
