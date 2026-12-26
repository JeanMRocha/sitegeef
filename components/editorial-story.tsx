"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { PageSection } from "@/lib/site-data";
import type { Locale } from "@/lib/multilingual";

type EditorialStoryProps = {
  sections: PageSection[];
  locale: Locale;
  /**
   * Slug da tela: só desloca o início da rotação de fotos das cenas,
   * para telas de uma cena não caírem todas na mesma foto. A foto
   * definitiva por tela vem da fatia de fotos (fotos-por-tela.md).
   */
  slug?: string;
};

const STORY_IMAGES = [
  {
    src: "/images/geef/geef-salao-2026.jpg",
    altPt: "Frequentadores reunidos no salão do Grupo Espírita Elias Francis em 2026",
    altEn: "Visitors gathered in the hall of Grupo Espírita Elias Francis in 2026",
    position: "center 52%",
  },
  {
    src: "/images/geef/pioneiros-geef.jpg",
    altPt: "Registro histórico dos pioneiros do Grupo Espírita Elias Francis",
    altEn: "Historical photograph of the pioneers of Grupo Espírita Elias Francis",
    position: "center 22%",
  },
  {
    src: "/images/geef/acao-fraterna.jpg",
    altPt: "Ação fraterna e entrega de cestas básicas realizada pelo GEEF",
    altEn: "Fraternal charity action and food basket delivery by GEEF",
    position: "center 28%",
  },
  {
    src: "/images/geef/reuniao-noite.jpg",
    altPt: "Reunião pública no salão do Grupo Espírita Elias Francis",
    altEn: "Public meeting inside Grupo Espírita Elias Francis hall",
    position: "center 68%",
  },
];

export function EditorialStory({ sections, locale, slug }: Readonly<EditorialStoryProps>) {
  const deslocamento = slug
    ? [...slug].reduce((soma, letra) => soma + letra.charCodeAt(0), 0) % STORY_IMAGES.length
    : 0;
  const cenaUnica = sections.length === 1;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const scenes = Array.from(root.querySelectorAll<HTMLElement>(".story-scene"));
    if (scenes.length === 0) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      scenes.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
          }
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -4% 0px" },
    );

    scenes.forEach((el) => observer.observe(el));

    // Smooth scroll parallax driving CSS --parallax (-1..1) on each scene
    let rafId = 0;
    const updateParallax = () => {
      rafId = 0;
      const vh = window.innerHeight || 1;
      scenes.forEach((scene) => {
        const rect = scene.getBoundingClientRect();
        const center = rect.top + rect.height * 0.5;
        const normalized = Math.max(-1, Math.min(1, (center - vh * 0.5) / (vh * 0.85)));
        scene.style.setProperty("--parallax", normalized.toFixed(3));
      });
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateParallax);
      }
    };

    updateParallax();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [sections.length]);

  return (
    <div ref={containerRef} className="story-stream">
      {sections.map((section, index) => {
        const isRight = index % 2 === 1;
        const isDarkGlass = index % 2 === 1;
        const image = STORY_IMAGES[(index + deslocamento) % STORY_IMAGES.length];
        const num = String(index + 1).padStart(2, "0");

        return (
          <section
            key={section.heading}
            className={`story-scene${isRight ? " story-scene--right" : " story-scene--left"}${cenaUnica ? " story-scene--compacta" : ""}`}
          >
            <img
              src={image.src}
              alt={locale === "en" ? image.altEn : image.altPt}
              className="story-scene-bg"
              style={{ objectPosition: image.position }}
              loading={index === 0 ? "eager" : "lazy"}
            />
            <div className="story-scene-scrim" aria-hidden="true" />
            <div className="story-scene-glow" aria-hidden="true" />

            <div className="story-scene-inner">
              <article
                className={`story-glass${isDarkGlass ? " story-glass--dark" : " story-glass--light"}`}
              >
                <span className="story-kicker">
                  {num} · {section.heading}
                </span>
                <h2>{section.heading}</h2>
                <p className="story-text">{section.text}</p>

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="story-points">
                    {section.bullets.map((bullet, bulletIndex) => (
                      <li
                        key={bullet}
                        style={{ "--i": bulletIndex } as CSSProperties}
                      >
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </div>
          </section>
        );
      })}
    </div>
  );
}
