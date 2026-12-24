"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/multilingual";

type CarouselItem = {
  href: string;
  tagPt: string;
  tagEn: string;
  titlePt: string;
  titleEn: string;
  whenPt: string;
  whenEn: string;
  ctaPt: string;
  ctaEn: string;
};

const ITEMS: CarouselItem[] = [
  {
    href: "/reuniao-publica/programacao",
    tagPt: "Quintas-feiras",
    tagEn: "Thursdays",
    titlePt: "Reunião Pública",
    titleEn: "Public Meeting",
    whenPt: "Palestra, prece e passes · Entrada aberta",
    whenEn: "Lecture, prayer & passes · Open doors",
    ctaPt: "Ver programação",
    ctaEn: "View program",
  },
  {
    href: "/estudos",
    tagPt: "Terças-feiras",
    tagEn: "Tuesdays",
    titlePt: "Estudos Doutrinários",
    titleEn: "Doctrinal Study",
    whenPt: "Grupos de estudo e reflexão fraterna",
    whenEn: "Open study and reflection groups",
    ctaPt: "Conhecer os estudos",
    ctaEn: "Explore studies",
  },
  {
    href: "/evangelho-no-lar",
    tagPt: "Em casa",
    tagEn: "At home",
    titlePt: "Evangelho no Lar",
    titleEn: "Gospel at Home",
    whenPt: "Guia simples e interativo para fazer com a família",
    whenEn: "Simple interactive guide for your family",
    ctaPt: "Fazer juntos",
    ctaEn: "Start guide",
  },
  {
    href: "/atendimento-fraterno",
    tagPt: "Acolhimento",
    tagEn: "Support",
    titlePt: "Atendimento Fraterno",
    titleEn: "Fraternal Support",
    whenPt: "Escuta respeitosa, orientação e diálogo",
    whenEn: "Respectful listening, guidance & care",
    ctaPt: "Saiba como funciona",
    ctaEn: "Learn more",
  },
  {
    href: "/evangelizacao",
    tagPt: "Família",
    tagEn: "Family",
    titlePt: "Evangelização",
    titleEn: "Youth & Child Study",
    whenPt: "Atividades para crianças, jovens e pais",
    whenEn: "Activities for children, youth & parents",
    ctaPt: "Ver detalhes",
    ctaEn: "See details",
  },
];

const AUTO_MS = 5200;

export function HomeScheduleCarousel({ locale }: Readonly<{ locale: Locale }>) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const current = ITEMS[index];
  const isEn = locale === "en";

  useEffect(() => {
    if (paused) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % ITEMS.length);
    }, AUTO_MS);

    return () => window.clearInterval(timer);
  }, [paused]);

  function prev() {
    setIndex((i) => (i - 1 + ITEMS.length) % ITEMS.length);
  }

  function next() {
    setIndex((i) => (i + 1) % ITEMS.length);
  }

  return (
    <aside
      className="hero-carousel"
      aria-label={isEn ? "Weekly gatherings carousel" : "Carrossel de encontros da casa"}
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="hero-carousel-top">
        <span className="hero-carousel-label">
          {String(index + 1).padStart(2, "0")} / {String(ITEMS.length).padStart(2, "0")} ·{" "}
          {isEn ? current.tagEn : current.tagPt}
        </span>

        <div className="hero-carousel-nav">
          <button
            type="button"
            className="hero-carousel-arrow"
            onClick={prev}
            aria-label={isEn ? "Previous gathering" : "Encontro anterior"}
          >
            ‹
          </button>
          <button
            type="button"
            className="hero-carousel-arrow"
            onClick={next}
            aria-label={isEn ? "Next gathering" : "Próximo encontro"}
          >
            ›
          </button>
        </div>
      </div>

      <Link key={current.href} href={current.href} className="hero-carousel-link">
        <strong className="hero-carousel-title">
          {isEn ? current.titleEn : current.titlePt}
        </strong>
        <span className="hero-carousel-desc">
          {isEn ? current.whenEn : current.whenPt}
        </span>
        <span className="hero-carousel-cta">
          {isEn ? current.ctaEn : current.ctaPt} <span aria-hidden="true">→</span>
        </span>
      </Link>

      <div className="hero-carousel-bars" role="tablist" aria-label={isEn ? "Choose gathering" : "Escolha o encontro"}>
        {ITEMS.map((item, i) => {
          const isActive = i === index;
          return (
            <button
              key={item.href}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={isEn ? item.titleEn : item.titlePt}
              className={`hero-carousel-bar${isActive ? " is-active" : ""}${isActive && paused ? " is-paused" : ""}`}
              onClick={() => setIndex(i)}
            >
              <span className="hero-carousel-bar-fill" />
            </button>
          );
        })}
      </div>
    </aside>
  );
}
