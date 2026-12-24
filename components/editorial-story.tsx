"use client";

import { useEffect, useRef } from "react";
import type { PageSection } from "@/lib/site-data";
import type { Locale } from "@/lib/multilingual";

type EditorialStoryProps = {
  sections: PageSection[];
  locale: Locale;
};

const STORY_IMAGES = [
  {
    src: "/images/editorial/missao-luz.jpg",
    altPt: "Luz natural atravessando folhas verdes sobre parede clara",
    altEn: "Warm morning sunlight filtering through green leaves on a light wall",
  },
  {
    src: "/images/editorial/historia-estudo.jpg",
    altPt: "Mesa de estudo em madeira clara com livros, caderno e chá",
    altEn: "Light oak study table with books, notebook, and warm tea",
  },
  {
    src: "/images/editorial/valores-fraternidade.jpg",
    altPt: "Velas suaves e arranjo botânico em tons uva e sálvia sobre linho",
    altEn: "Soft candles and plum and sage botanical stems on natural linen",
  },
  {
    src: "/images/editorial/hero-casa.jpg",
    altPt: "Interior luminoso e acolhedor de casa de estudos com plantas verdes",
    altEn: "Bright, welcoming interior of a study house with greenery",
  },
];

export function EditorialStory({ sections, locale }: Readonly<EditorialStoryProps>) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>(".story-reveal"));
    if (targets.length === 0) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.16, rootMargin: "0px 0px -6% 0px" },
    );

    targets.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [sections.length]);

  return (
    <div ref={containerRef} className="story-stream">
      {sections.map((section, index) => {
        const isReverse = index % 2 === 1;
        const isDark = index % 2 === 1;
        const image = STORY_IMAGES[index % STORY_IMAGES.length];
        const num = String(index + 1).padStart(2, "0");

        return (
          <section
            key={section.heading}
            className={`story-band${isDark ? " story-band--dark" : " story-band--light"}`}
          >
            <div className={`story-band-inner${isReverse ? " story-band-inner--reverse" : ""}`}>
              <div className="story-media story-reveal">
                <img
                  src={image.src}
                  alt={locale === "en" ? image.altEn : image.altPt}
                  loading={index === 0 ? "eager" : "lazy"}
                />
              </div>

              <div className="story-copy story-reveal">
                <span className="story-kicker">
                  {num} · {section.heading}
                </span>
                <h2>{section.heading}</h2>
                <p className="story-text">{section.text}</p>

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="story-points">
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
