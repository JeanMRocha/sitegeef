import Link from "next/link";
import type { ReactNode } from "react";

export type PublicHeroImageKey = "fachada" | "salao" | "pioneiros" | "acao" | "sede";

const HERO_IMAGE_MAP: Record<PublicHeroImageKey, { src: string; position: string }> = {
  fachada: { src: "/images/geef/geef-fachada-2026.jpg", position: "center 30%" },
  salao: { src: "/images/geef/geef-salao-2026.jpg", position: "center 52%" },
  pioneiros: { src: "/images/geef/pioneiros-geef.jpg", position: "center 24%" },
  acao: { src: "/images/geef/acao-fraterna.jpg", position: "center 28%" },
  sede: { src: "/images/geef/sede-geef.jpg", position: "center 42%" },
};

type PublicHeroProps = {
  image?: PublicHeroImageKey;
  title: string;
  subtitle?: string;
  intro?: string;
  breadcrumb?: {
    homeLabel: string;
    currentLabel: string;
  };
  action?: ReactNode;
  compact?: boolean;
};

export function PublicHero({
  image = "fachada",
  title,
  subtitle,
  intro,
  breadcrumb,
  action,
  compact = false,
}: Readonly<PublicHeroProps>) {
  const media = HERO_IMAGE_MAP[image];

  return (
    <section
      className={`story-hero${compact ? " public-hero--compact" : ""}`}
      aria-label={title}
    >
      <img
        src={media.src}
        alt=""
        className="story-hero-bg"
        style={{ objectPosition: media.position }}
        aria-hidden="true"
      />
      <div className="story-hero-overlay" aria-hidden="true" />
      <div className="story-hero-inner">
        {breadcrumb && (
          <nav
            className="content-breadcrumb story-breadcrumb"
            aria-label={breadcrumb.homeLabel === "Home" ? "Breadcrumb" : "Navegação estrutural"}
          >
            <Link href="/">{breadcrumb.homeLabel}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{breadcrumb.currentLabel}</span>
          </nav>
        )}

        <div className="story-hero-heading">
          <h1>{title}</h1>
          {action}
        </div>

        {subtitle && <p className="story-hero-summary">{subtitle}</p>}
        {intro && <p className="story-hero-intro">{intro}</p>}
      </div>
    </section>
  );
}
