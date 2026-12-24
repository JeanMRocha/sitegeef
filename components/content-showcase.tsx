"use client";

import { useState } from "react";
import type { PageSection } from "@/lib/site-data";
import type { Locale } from "@/lib/multilingual";

type ContentShowcaseProps = {
  sections: PageSection[];
  locale: Locale;
};

function ShowcaseIcon({ index }: { index: number }) {
  const variant = index % 4;

  if (variant === 0) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 21s-7-4.5-9.2-8.8A5.4 5.4 0 0 1 12 6.6a5.4 5.4 0 0 1 9.2 5.6C19 16.5 12 21 12 21Z" />
      </svg>
    );
  }

  if (variant === 1) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </svg>
    );
  }

  if (variant === 2) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m12 3 2.4 5.1 5.6.7-4.1 3.9 1 5.6L12 15.6 7.1 18.3l1-5.6L4 8.8l5.6-.7L12 3Z" />
      </svg>
    );
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function ContentShowcase({ sections, locale }: Readonly<ContentShowcaseProps>) {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = sections[activeIndex] ?? sections[0];

  return (
    <section
      className="showcase-wrapper"
      aria-label={locale === "en" ? "Explore sections" : "Explore as seções"}
    >
      {/* Desktop: expanding hover deck (no vertical scroll) */}
      <div className="showcase-deck">
        {sections.map((section, index) => {
          const isActive = index === activeIndex;
          const toneClass = `showcase-panel--tone-${index % 4}`;
          const num = String(index + 1).padStart(2, "0");

          return (
            <button
              key={section.heading}
              type="button"
              className={`showcase-panel ${toneClass}${isActive ? " is-active" : ""}`}
              aria-expanded={isActive}
              onMouseEnter={() => setActiveIndex(index)}
              onFocus={() => setActiveIndex(index)}
              onClick={() => setActiveIndex(index)}
            >
              <span className="showcase-panel-glow" aria-hidden="true" />
              <div className="showcase-panel-head">
                <span className="showcase-panel-num">{num}</span>
                <span className="showcase-panel-icon">
                  <ShowcaseIcon index={index} />
                </span>
              </div>

              <div className="showcase-panel-body">
                <h2>{section.heading}</h2>

                {isActive ? (
                  <div className="showcase-panel-detail">
                    <p>{section.text}</p>
                    {section.bullets && section.bullets.length > 0 && (
                      <ul>
                        {section.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <span className="showcase-panel-hint" aria-hidden="true">
                    {locale === "en" ? "Hover to explore →" : "Passe o mouse →"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Tablet / Mobile: sleek pill tabs + animated active card */}
      <div className="showcase-mobile">
        <div className="showcase-tabs" role="tablist" aria-label={locale === "en" ? "Sections" : "Seções"}>
          {sections.map((section, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={`tab-${section.heading}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`showcase-tab showcase-tab--tone-${index % 4}${isActive ? " is-active" : ""}`}
                onClick={() => setActiveIndex(index)}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                {section.heading}
              </button>
            );
          })}
        </div>

        {current && (
          <article
            key={current.heading}
            role="tabpanel"
            className={`showcase-mobile-panel showcase-panel--tone-${activeIndex % 4}`}
          >
            <div className="showcase-panel-head">
              <span className="showcase-panel-num">
                {String(activeIndex + 1).padStart(2, "0")}
              </span>
              <span className="showcase-panel-icon">
                <ShowcaseIcon index={activeIndex} />
              </span>
            </div>
            <h2>{current.heading}</h2>
            <p>{current.text}</p>
            {current.bullets && current.bullets.length > 0 && (
              <ul>
                {current.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </article>
        )}
      </div>
    </section>
  );
}
