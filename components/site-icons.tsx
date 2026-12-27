import type { PublicNavGroupKey } from "@/lib/public-nav";

/**
 * Registro único de ícones do site (base dos menus públicos e,
 * desde 27/12/2026, do menu do admin). Ícone novo entra aqui —
 * sem conjunto paralelo e sem emoji como ícone.
 */
type IconProps = {
  className?: string;
  size?: number;
};

// Tamanho padrão na fonte única (print de Jean 27/12/2026:
// ícones desproporcionais na lateral/perfil). Sem size, o SVG
// nascia sem width/height e estourava a cápsula; agora todo
// ícone do registro renderiza com largura definida.
function IconShell({ children, className, size = 20 }: React.PropsWithChildren<IconProps>) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function GroupIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="3" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 4.13a3 3 0 0 1 0 5.74" />
    </IconShell>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </IconShell>
  );
}

export function HeartIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M20.8 4.6a5 5 0 0 0-7.1 0L12 6.3 10.3 4.6a5 5 0 0 0-7.1 7.1L12 20l8.8-8.3a5 5 0 0 0 0-7.1z" />
    </IconShell>
  );
}

export function LiveIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M9 16a5 5 0 1 1 0-8" />
      <path d="M15 8a5 5 0 1 1 0 8" />
      <path d="M12 6v12" />
    </IconShell>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M4 6a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z" />
      <path d="M6 4v16" />
      <path d="M9 8h7M9 12h7" />
    </IconShell>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m4 7 8 6 8-6" />
    </IconShell>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="8" r="3.25" />
      <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M8.5 12.5h7" />
      <path d="M8.5 15.5h4.5" />
    </IconShell>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M12 3 5 6v5c0 5 3.2 8.7 7 10 3.8-1.3 7-5 7-10V6z" />
      <path d="M9.5 12.2 11.3 14l3.7-4" />
    </IconShell>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="12" r="4.25" />
      <path d="M12 2.75V5" />
      <path d="M12 19v2.25" />
      <path d="M4.75 12H7" />
      <path d="M17 12h2.25" />
      <path d="m6.5 6.5 1.6 1.6" />
      <path d="m15.9 15.9 1.6 1.6" />
      <path d="m17.5 6.5-1.6 1.6" />
      <path d="m8.1 15.9-1.6 1.6" />
    </IconShell>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M16.6 14.8A7 7 0 0 1 9.2 7.4 6.8 6.8 0 1 0 16.6 14.8Z" />
    </IconShell>
  );
}

export function ArrowIcon(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </IconShell>
  );
}

/* Ícones dos grupos/subpáginas públicos, extraídos de
   components/menu-icones.tsx sem mudança de desenho. */
export function IconeGrupoPublico({ groupKey, size = 20 }: { groupKey: PublicNavGroupKey; size?: number }) {
  switch (groupKey) {
    case "quem-somos":
      return (
        <IconShell size={size}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </IconShell>
      );
    case "oferecemos":
      return (
        <IconShell size={size}>
          <path d="M12 20.5s-7-4.4-9-8.6A5.3 5.3 0 0 1 12 6.5a5.3 5.3 0 0 1 9 5.4c-2 4.2-9 8.6-9 8.6Z" />
        </IconShell>
      );
    case "reuniao-publica":
      return (
        <IconShell size={size}>
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </IconShell>
      );
    case "biblioteca":
      return (
        <IconShell size={size}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </IconShell>
      );
    case "participe":
      return (
        <IconShell size={size}>
          <path d="m12 3 2.3 4.9 5.4.7-3.9 3.8.9 5.4L12 15.2l-4.7 2.6.9-5.4-3.9-3.8 5.4-.7L12 3Z" />
        </IconShell>
      );
  }
}

export function IconeSubpaginaPublica({ href, size = 15 }: { href: string; size?: number }) {

  if (href === "/quem-somos") {
    return (
      <IconShell size={size}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
        <path d="M16 11.5a3 3 0 1 0 0-6M18 20a5 5 0 0 0-3-4.6" />
      </IconShell>
    );
  }
  if (href === "/institucional") {
    return (
      <IconShell size={size}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="m9 12 2 2 4-4" />
      </IconShell>
    );
  }
  if (href === "/estatuto-e-regras") {
    return (
      <IconShell size={size}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </IconShell>
    );
  }
  if (href === "/identidade-visual") {
    return (
      <IconShell size={size}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="9" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none" />
      </IconShell>
    );
  }
  if (href === "/atividades" || href === "/reuniao-publica/escalas") {
    return (
      <IconShell size={size}>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </IconShell>
    );
  }
  if (href === "/evangelizacao") {
    return (
      <IconShell size={size}>
        <circle cx="12" cy="7" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </IconShell>
    );
  }
  if (href === "/atendimento-fraterno" || href === "/participe/doacoes") {
    return (
      <IconShell size={size}>
        <path d="M12 20.5s-7-4.4-9-8.6A5.3 5.3 0 0 1 12 6.5a5.3 5.3 0 0 1 9 5.4c-2 4.2-9 8.6-9 8.6Z" />
      </IconShell>
    );
  }
  if (href === "/estudos" || href === "/biblioteca/livros" || href === "/reuniao-publica/leitura") {
    return (
      <IconShell size={size}>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </IconShell>
    );
  }
  if (href === "/evangelho-no-lar" || href === "/reuniao-publica") {
    return (
      <IconShell size={size}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      </IconShell>
    );
  }
  if (href === "/reuniao-publica/programacao") {
    return (
      <IconShell size={size}>
        <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
      </IconShell>
    );
  }
  if (href === "/reuniao-publica/musicas") {
    return (
      <IconShell size={size}>
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </IconShell>
    );
  }
  if (href === "/reuniao-publica/avisos") {
    return (
      <IconShell size={size}>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </IconShell>
    );
  }
  if (href === "/reuniao-publica/live") {
    return (
      <IconShell size={size}>
        <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
        <path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4" />
        <path d="M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2" />
      </IconShell>
    );
  }
  if (href === "/biblioteca/leitor") {
    return (
      <IconShell size={size}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </IconShell>
    );
  }
  if (href === "/noticias") {
    return (
      <IconShell size={size}>
        <path d="M4 4h14v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Z" />
        <path d="M18 8h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4M8 9h6M8 13h6M8 17h4" />
      </IconShell>
    );
  }
  return (
    <IconShell size={size}>
      <path d="m12 3 2.3 4.9 5.4.7-3.9 3.8.9 5.4L12 15.2l-4.7 2.6.9-5.4-3.9-3.8 5.4-.7L12 3Z" />
    </IconShell>
  );
}

/* Ícones do menu do admin (Jean, 27/12/2026: menu em ícones como
   os públicos). Mesmo traço da base; reusar os de cima quando o
   assunto já existe (casa, pessoas, calendário, livro, coração). */

export function HomeIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </IconShell>
  );
}

export function DashboardIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </IconShell>
  );
}

export function ScaleIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M12 3v18M8 21h8M12 6H5m7 0h7" />
      <path d="m5 6-2.5 6a3.5 3.5 0 0 0 5 0L5 6Zm14 0-2.5 6a3.5 3.5 0 0 0 5 0L19 6Z" />
    </IconShell>
  );
}

export function FolderIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    </IconShell>
  );
}

export function SettingsIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
    </IconShell>
  );
}

export function CpuIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="10" y="10" width="4" height="4" rx="1" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </IconShell>
  );
}

export function FileIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </IconShell>
  );
}

export function PaletteIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="9" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none" />
    </IconShell>
  );
}

export function MapPinIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.8" />
    </IconShell>
  );
}

export function BuildingIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
      <path d="M16 9h3a1.5 1.5 0 0 1 1.5 1.5V21M2.5 21h19" />
      <path d="M8 7h3M8 11h3M8 15h3" />
    </IconShell>
  );
}

export function ListIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
    </IconShell>
  );
}

export function BellIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </IconShell>
  );
}

export function MusicIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </IconShell>
  );
}

export function StarIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="m12 3 2.3 4.9 5.4.7-3.9 3.8.9 5.4L12 15.2l-4.7 2.6.9-5.4-3.9-3.8 5.4-.7L12 3Z" />
    </IconShell>
  );
}

export function ClockIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </IconShell>
  );
}

export function CheckIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="m4.5 12.5 5 5 10-11" />
    </IconShell>
  );
}

export function CoinsIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <circle cx="9" cy="9" r="6" />
      <path d="M14.5 5.2A6 6 0 1 1 9 15.5M9 6.5v5M7.2 8h3.6M7.2 10.5h3.6" />
    </IconShell>
  );
}

export function BoxIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="m12 2.8 9 4.7v9L12 21.2l-9-4.7v-9Z" />
      <path d="m3 7.5 9 4.7 9-4.7M12 12.2v9" />
    </IconShell>
  );
}

export function ChartIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M4 20V10M10 20V4M16 20v-8M21 20H3" />
    </IconShell>
  );
}

export function GraduationIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="m12 4 10 5-10 5L2 9Z" />
      <path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5M22 9v5" />
    </IconShell>
  );
}

export function SparkleIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z" />
      <path d="M19 15.5l.8 2.2 2.2.8-2.2.8L19 21.5l-.8-2.2-2.2-.8 2.2-.8Z" />
    </IconShell>
  );
}

export function VideoIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <rect x="2.5" y="6" width="13" height="12" rx="3" />
      <path d="m15.5 10.5 6-3.5v10l-6-3.5" />
    </IconShell>
  );
}

export function DatabaseIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <ellipse cx="12" cy="5.5" rx="8" ry="3" />
      <path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </IconShell>
  );
}

export function LanguagesIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M4 5h9M8.5 3v2c0 4-2.5 7.5-5.5 9.5M6 8.5c1.2 2.8 3.8 5.4 7 6.5" />
      <path d="m13 21 4.5-10L22 21M14.8 17h5.4" />
    </IconShell>
  );
}

export function BugIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <rect x="7" y="7" width="10" height="13" rx="5" />
      <path d="M12 7V4M8.5 4.5 7 7M15.5 4.5 17 7M3 13h4M17 13h4M4 19l3.5-2M20 19l-3.5-2M4 8l3.5 1.5M20 8l-3.5 1.5" />
    </IconShell>
  );
}

export function KeyIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <circle cx="8" cy="15" r="4.5" />
      <path d="m11.2 11.8 8.3-8.3M17 6l3 3M14 9l2.5 2.5" />
    </IconShell>
  );
}

export function CakeIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6" />
      <path d="M5 17c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0" />
      <path d="M12 13V9.5M12 6.5a1.6 1.6 0 1 0 0-.01" />
    </IconShell>
  );
}

export function HistoryIcon({ size = 20, ...props }: IconProps) {
  return (
    <IconShell size={size} {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 1 2.5 6" />
      <path d="M3.5 18.5v-5h5M12 8v4.5l3 2" />
    </IconShell>
  );
}
