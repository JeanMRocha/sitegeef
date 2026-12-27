"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  BellIcon,
  BookIcon,
  BoxIcon,
  BugIcon,
  BuildingIcon,
  CakeIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  ClockIcon,
  CoinsIcon,
  CpuIcon,
  DashboardIcon,
  DatabaseIcon,
  FileIcon,
  FolderIcon,
  GraduationIcon,
  GroupIcon,
  HeartIcon,
  HistoryIcon,
  HomeIcon,
  KeyIcon,
  LanguagesIcon,
  ListIcon,
  LiveIcon,
  MailIcon,
  MapPinIcon,
  MusicIcon,
  PaletteIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldIcon,
  SparkleIcon,
  StarIcon,
  UserIcon,
  VideoIcon,
} from "@/components/site-icons";
import {
  isAdminContextItemActive,
  type AdminContextItem,
} from "@/lib/admin-context-navigation";
import type {
  AdminShellArea,
  AdminShellAreaItem,
} from "@/lib/admin-shell-navigation";

/**
 * Menu do admin em ícones (Jean, 27/12/2026): "podemos fazer de
 * ícones o menu assim como mudou nos menus públicos. Com
 * possibilidade de puxar pro lado e ao clicar abrem-se os
 * submenu de ícones também".
 *
 * Mesmo padrão dos públicos: cápsula de vidro + rótulo, grupo
 * ativo aceso, faixa que puxa para o lado e popover de ícones
 * ao tocar num grupo. Ícones só do registro único
 * (components/site-icons.tsx), sem emoji.
 *
 * Só no celular: no desktop o menu de palavras atual já cabe e
 * funciona, então ele fica (decisão registrada no RESUMO).
 * Grupo sem submenu (Painel) navega direto ao tocar.
 */

function IconeArea({ area }: { area: AdminShellArea }) {
  switch (area) {
    case "painel":
      return <DashboardIcon />;
    case "perfil":
      return <UserIcon />;
    case "geef":
      return <HomeIcon />;
    case "pessoas":
      return <GroupIcon />;
    case "reuniao-publica":
      return <CalendarIcon />;
    case "governanca":
      return <ScaleIcon />;
    case "documentos":
      return <FolderIcon />;
    case "operacao":
      return <SettingsIcon />;
    case "sistema":
      return <CpuIcon />;
  }
}

/** Ícone do item de submenu pelo assunto (rótulo da fonte única). */
function IconeItem({ label }: { label: string }) {
  const l = label.toLowerCase();
  const size = 18;
  if (l === "início") return <HomeIcon size={size} />;
  if (l.includes("música") || l.includes("musica") || l.includes("passes") || l.includes("autores") || l.includes("versões"))
    return <MusicIcon size={size} />;
  if (l.includes("catálogo") || l.includes("biblioteca") || l.includes("empréstimo") || l.includes("leitura") || l.includes("livraria") || l.includes("temas") || l.includes("estudos"))
    return <BookIcon size={size} />;
  if (l.includes("escala") || l.includes("agenda") || l.includes("sessões") || l.includes("assembleia"))
    return <CalendarIcon size={size} />;
  if (l.includes("pessoa") || l.includes("tarefeiro") || l.includes("usuário") || l.includes("família") || l.includes("criança") || l.includes("voluntariado"))
    return <GroupIcon size={size} />;
  if (l.includes("aniversariante")) return <CakeIcon size={size} />;
  if (l.includes("histórico") || l.includes("fichas")) return <HistoryIcon size={size} />;
  if (l.includes("allowlist") || l.includes("acesso")) return <KeyIcon size={size} />;
  if (l.includes("aprovação")) return <CheckIcon size={size} />;
  if (l.includes("financeiro") || l.includes("contas") || l.includes("lançamento") || l.includes("dre") || l.includes("plano de contas"))
    return <CoinsIcon size={size} />;
  if (l.includes("patrimônio")) return <BoxIcon size={size} />;
  if (l.includes("relatório") || l.includes("observabilidade") || l.includes("planejamento"))
    return <ChartIcon size={size} />;
  if (l.includes("notificaç") || l.includes("avisos")) return <BellIcon size={size} />;
  if (l.includes("comunicação")) return <MailIcon size={size} />;
  if (l.includes("atendimento") || l.includes("fraterno") || l.includes("recepção") || l.includes("apse") || l.includes("campanha"))
    return <HeartIcon size={size} />;
  if (l.includes("evangelho") || l.includes("evangelização") || l.includes("prece") || l.includes("palestra") || l.includes("mediunidade") || l.includes("irradiação") || l.includes("juventude"))
    return <SparkleIcon size={size} />;
  if (l.includes("curso") || l.includes("turma")) return <GraduationIcon size={size} />;
  if (l.includes("reuniões virtuais") || l.includes("exibição")) return <VideoIcon size={size} />;
  if (l.includes("controle")) return <LiveIcon size={size} />;
  if (l.includes("identidade")) return <PaletteIcon size={size} />;
  if (l.includes("endereço")) return <MapPinIcon size={size} />;
  if (l.includes("instituição") || l.includes("departamento") || l.includes("diretoria") || l.includes("cargo"))
    return <BuildingIcon size={size} />;
  if (l.includes("lgpd") || l.includes("consentimento") || l.includes("termos") || l.includes("auditoria"))
    return <ShieldIcon size={size} />;
  if (l.includes("supabase") || l.includes("migraç") || l.includes("fila")) return <DatabaseIcon size={size} />;
  if (l.includes("idioma")) return <LanguagesIcon size={size} />;
  if (l.includes("erro") || l.includes("fix")) return <BugIcon size={size} />;
  if (l.includes("tarefa")) return <ClockIcon size={size} />;
  if (l.includes("funç") || l.includes("documento") || l.includes("modelo") || l.includes("pedido") || l.includes("descritivo") || l.includes("missão") || l.includes("contato") || l.includes("dados"))
    return <FileIcon size={size} />;
  if (l.includes("minha área")) return <UserIcon size={size} />;
  if (l.includes("reunião")) return <CalendarIcon size={size} />;
  return <StarIcon size={size} />;
}

export type AdminMenuIconesProps = {
  area: AdminShellArea;
  topAreas: readonly AdminShellAreaItem[];
  routes: Record<string, string>;
  /** Submenus por área (contextMenus); música entra como itens da área. */
  submenus: Partial<Record<AdminShellArea, readonly AdminContextItem[]>>;
  pathname: string;
  searchParams: { get(name: string): string | null };
};

export function AdminMenuIcones({
  area,
  topAreas,
  routes,
  submenus,
  pathname,
  searchParams,
}: AdminMenuIconesProps) {
  const [aberto, setAberto] = useState<AdminShellArea | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const botoesRef = useRef(new Map<AdminShellArea, HTMLButtonElement>());

  // Grupo ativo visível na faixa, mesmo puxando para o lado.
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [area]);

  useEffect(() => {
    if (!aberto) return;
    function fechar(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const grupo = aberto;
      setAberto(null);
      if (grupo) botoesRef.current.get(grupo)?.focus();
    }
    function fora(event: MouseEvent | TouchEvent) {
      const alvo = event.target as Node;
      if (navRef.current?.contains(alvo) || popoverRef.current?.contains(alvo)) return;
      setAberto(null);
    }
    document.addEventListener("keydown", fechar);
    document.addEventListener("mousedown", fora);
    document.addEventListener("touchstart", fora);
    return () => {
      document.removeEventListener("keydown", fechar);
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("touchstart", fora);
    };
  }, [aberto]);

  const itensAbertos = aberto ? submenus[aberto] : undefined;
  const rotuloAberto = topAreas.find((item) => item.key === aberto)?.label;

  return (
    <>
      <nav ref={navRef} className="admin-menu-icones" aria-label="Seções do painel">
        {topAreas.map((item) => {
          const temSubmenu = (submenus[item.key]?.length ?? 0) > 0;
          const ativo = area === item.key;
          const estaAberto = aberto === item.key;
          const conteudo = (
            <>
              <span className="admin-menu-icones-capsula" aria-hidden="true">
                <IconeArea area={item.key} />
              </span>
              <span className="admin-menu-icones-rotulo">
                {item.shortLabel ?? item.label}
              </span>
            </>
          );
          const classe = `admin-menu-icones-btn${ativo ? " is-route-active" : ""}${estaAberto ? " is-open" : ""}`;
          return temSubmenu ? (
            <button
              key={item.key}
              ref={(el) => {
                if (el) botoesRef.current.set(item.key, el);
              }}
              type="button"
              className={classe}
              aria-expanded={estaAberto}
              aria-haspopup="menu"
              aria-current={ativo ? "true" : undefined}
              aria-label={`${item.label}: ${item.note}`}
              onClick={() => setAberto(estaAberto ? null : item.key)}
            >
              {conteudo}
            </button>
          ) : (
            <Link
              key={item.key}
              href={routes[item.key]}
              className={classe}
              aria-current={ativo ? "true" : undefined}
              aria-label={`${item.label}: ${item.note}`}
            >
              {conteudo}
            </Link>
          );
        })}
      </nav>

      {aberto && itensAbertos && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            className="admin-menu-icones-popover"
            role="menu"
            aria-label={rotuloAberto}
          >
            {itensAbertos.map((item) => {
              const ativo = isAdminContextItemActive(item, pathname, searchParams);
              return (
                <Link
                  key={`${aberto}-${item.label}-${item.href}`}
                  href={item.href}
                  role="menuitem"
                  className={`admin-menu-icones-popover-item${ativo ? " is-active" : ""}`}
                  aria-current={ativo ? "page" : undefined}
                  onClick={() => setAberto(null)}
                >
                  <span className="admin-menu-icones-popover-capsula" aria-hidden="true">
                    <IconeItem label={item.label} />
                  </span>
                  <span className="admin-menu-icones-popover-rotulo">{item.label}</span>
                </Link>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
