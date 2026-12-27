"use client";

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
import type { AdminShellArea } from "@/lib/admin-shell-navigation";

/**
 * Ícones das áreas e dos itens do admin (Jean, 27/12/2026),
 * só do registro único (components/site-icons.tsx), sem emoji.
 * Usados pelo menu lateral, pelo submenu em ícones do topo e
 * pelas opções de sistema dentro do perfil.
 */

export function IconeArea({ area }: { area: AdminShellArea }) {
  const size = 20;
  switch (area) {
    case "painel":
      return <DashboardIcon size={size} />;
    case "perfil":
      return <UserIcon size={size} />;
    case "geef":
      return <HomeIcon size={size} />;
    case "pessoas":
      return <GroupIcon size={size} />;
    case "reuniao-publica":
      return <CalendarIcon size={size} />;
    case "biblioteca":
      return <BookIcon size={size} />;
    case "financeiro":
      return <CoinsIcon size={size} />;
    case "governanca":
      return <ScaleIcon size={size} />;
    case "documentos":
      return <FolderIcon size={size} />;
    case "operacao":
      return <SettingsIcon size={size} />;
    case "sistema":
      return <CpuIcon size={size} />;
  }
}

/** Ícone do item de submenu pelo assunto (rótulo da fonte única). */
export function IconeItem({ label }: { label: string }) {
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
