export type PublicNavLink = {
  href: string;
  label: string;
  shortLabel?: string;
  openInNewTab?: boolean;
};

export type PublicNavGroupKey =
  | "quem-somos"
  | "oferecemos"
  | "reuniao-publica"
  | "biblioteca"
  | "participe";

export type PublicNavGroup = {
  key: PublicNavGroupKey;
  href: string;
  label: string;
  shortLabel: string;
  links: PublicNavLink[];
};

export const PUBLIC_NAV_GROUPS: PublicNavGroup[] = [
  {
    key: "quem-somos",
    href: "/quem-somos",
    label: "Quem somos",
    shortLabel: "A Casa",
    links: [
      { href: "/quem-somos", label: "Quem somos", shortLabel: "Quem somos" },
      { href: "/institucional", label: "Credibilidade e filiações", shortLabel: "Credibilidade" },
      { href: "/estatuto-e-regras", label: "Estatuto e Regras", shortLabel: "Estatuto" },
      { href: "/identidade-visual", label: "Identidade visual", shortLabel: "Marca" },
    ],
  },
  {
    key: "oferecemos",
    href: "/atividades",
    label: "O que oferecemos",
    shortLabel: "Atividades",
    links: [
      { href: "/atividades", label: "Atividades", shortLabel: "Atividades" },
      { href: "/evangelizacao", label: "Evangelização", shortLabel: "Evangelização" },
      { href: "/atendimento-fraterno", label: "Atendimento fraterno", shortLabel: "Atendimento" },
      { href: "/estudos", label: "Estudos", shortLabel: "Estudos" },
      { href: "/evangelho-no-lar", label: "Evangelho no Lar", shortLabel: "Evangelho" },
    ],
  },
  {
    key: "reuniao-publica",
    href: "/reuniao-publica",
    label: "Reunião pública",
    shortLabel: "Reunião",
    links: [
      { href: "/reuniao-publica", label: "Visão geral", shortLabel: "Visão geral" },
      { href: "/reuniao-publica/programacao", label: "Programação", shortLabel: "Programação" },
      { href: "/reuniao-publica/musicas", label: "Músicas", shortLabel: "Músicas" },
      { href: "/reuniao-publica/avisos", label: "Avisos", shortLabel: "Avisos" },
      { href: "/reuniao-publica/leitura", label: "Leituras", shortLabel: "Leituras" },
      { href: "/reuniao-publica/escalas", label: "Escalas", shortLabel: "Escalas" },
      { href: "/reuniao-publica/live", label: "Ao vivo", shortLabel: "Ao vivo" },
    ],
  },
  {
    key: "biblioteca",
    href: "/biblioteca",
    label: "Biblioteca",
    shortLabel: "Biblioteca",
    links: [
      { href: "/biblioteca/livros", label: "Catálogo de livros", shortLabel: "Livros" },
      { href: "/biblioteca/leitor", label: "Área do leitor", shortLabel: "Leitor" },
    ],
  },
  {
    key: "participe",
    href: "/participe",
    label: "Participe",
    shortLabel: "Participe",
    links: [
      { href: "/participe/voluntariado", label: "Voluntariado", shortLabel: "Voluntariado" },
      { href: "/participe/doacoes", label: "Doações", shortLabel: "Doações" },
      { href: "/noticias", label: "Notícias e Eventos", shortLabel: "Notícias" },
    ],
  },
];

export function isMusicRoute(pathname: string): boolean {
  return (
    pathname === "/reuniao-publica/musicas" ||
    pathname.startsWith("/reuniao-publica/musicas/") ||
    pathname === "/musicas" ||
    pathname.startsWith("/musicas/")
  );
}

export function findActiveNavGroup(pathname: string): PublicNavGroup | undefined {
  return (
    PUBLIC_NAV_GROUPS.find((group) => pathname === group.href) ??
    PUBLIC_NAV_GROUPS.find((group) =>
      group.links.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)),
    )
  );
}

export function isNavLinkActive(pathname: string, href: string, onMusicPath = false): boolean {
  if (onMusicPath && href === "/reuniao-publica") return false;
  if (href === "/reuniao-publica") return pathname === href;
  if (onMusicPath && (href === "/reuniao-publica/musicas" || href === "/musicas")) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
