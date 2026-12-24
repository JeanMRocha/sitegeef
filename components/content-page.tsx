import { type ContentPage } from "@/lib/site-data";
import { type Locale } from "@/lib/multilingual";
import Link from "next/link";
import { IconMusic } from "@/components/icons";
import { BookIcon, GroupIcon, HeartIcon, MailIcon } from "@/components/site-icons";
import { EvangelhoLarGuide } from "@/components/evangelho-lar-guide";
import { EditorialStory } from "@/components/editorial-story";

type ContentPageViewProps = {
  page: ContentPage;
  locale: Locale;
  slug: string;
  compactHero?: boolean;
  sequenceDiagram?: boolean;
};

function ProgramacaoStepIcon({ label }: { label: string }) {
  if (label.startsWith("Música")) return <IconMusic size={20} />;
  if (label.startsWith("Avisos")) return <MailIcon />;
  if (label.startsWith("Leitura")) return <BookIcon />;
  if (label.startsWith("Prece")) return <HeartIcon />;
  if (label.startsWith("Palestra")) return <GroupIcon />;
  if (label.startsWith("Passe")) return <HeartIcon />;
  return <GroupIcon />;
}

export function ContentPageView({
  page,
  locale,
  slug,
  compactHero = false,
  sequenceDiagram = false,
}: Readonly<ContentPageViewProps>) {
  const isAgenda = slug === "agenda";
  const useEditorialStory =
    slug !== "evangelho-no-lar" &&
    !sequenceDiagram &&
    !isAgenda &&
    page.sections.length >= 2;
  const highlightFirstCard = !sequenceDiagram && !isAgenda && page.sections.length >= 3;

  return (
    <main className={`content-page${isAgenda ? " content-page--compact" : ""}${useEditorialStory ? " content-page--story" : ""}`}>
      {useEditorialStory ? (
        <section className="story-hero" aria-label={page.title}>
          <img
            src="/images/geef/geef-fachada-2026.jpg"
            alt=""
            className="story-hero-bg"
            style={{ objectPosition: "center 30%" }}
            aria-hidden="true"
          />
          <div className="story-hero-overlay" aria-hidden="true" />
          <div className="story-hero-inner">
            <nav className="content-breadcrumb story-breadcrumb" aria-label={locale === "en" ? "Breadcrumb" : "Navegação estrutural"}>
              <Link href="/">{locale === "en" ? "Home" : "Início"}</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{page.title}</span>
            </nav>

            <div className="story-hero-heading">
              <h1>{page.title}</h1>
              {slug === "participe-voluntariado" && page.ctaHref && page.ctaLabel && (
                <Link className="content-hero-action" href={page.ctaHref}>
                  {page.ctaLabel} <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>

            {page.summary && <p className="story-hero-summary">{page.summary}</p>}
            {!compactHero && page.intro && <p className="story-hero-intro">{page.intro}</p>}

            <p className="story-scroll-cue" aria-hidden="true">
              {locale === "en" ? "Scroll to discover" : "Role para descobrir"} <span>↓</span>
            </p>
          </div>
        </section>
      ) : (
        <section className="content-hero content-hero--editorial">
          <span className="content-hero-orb content-hero-orb--one" aria-hidden="true" />
          <span className="content-hero-orb content-hero-orb--two" aria-hidden="true" />
          <div className="content-hero-body">
            <nav className="content-breadcrumb" aria-label={locale === "en" ? "Breadcrumb" : "Navegação estrutural"}>
              <Link href="/">{locale === "en" ? "Home" : "Início"}</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{page.title}</span>
            </nav>

            <div className="content-copy">
              <div className="content-copy-heading">
                <h1>{page.title}</h1>
                {slug === "evangelho-no-lar" && (
                  <Link className="content-hero-action" href="/evangelho-no-lar/guia">
                    {locale === "en" ? "Let's do it together" : "Vamos fazer juntos"} <span aria-hidden="true">→</span>
                  </Link>
                )}
                {slug === "participe-voluntariado" && page.ctaHref && page.ctaLabel && (
                  <Link className="content-hero-action" href={page.ctaHref}>
                    {page.ctaLabel} <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
              <div className="content-copy-body">
                {page.summary && <p className="content-summary">{page.summary}</p>}
                {!compactHero && page.intro && <p className="content-intro">{page.intro}</p>}
              </div>
            </div>
          </div>
        </section>
      )}

      {slug === "evangelho-no-lar" ? (
        <EvangelhoLarGuide locale={locale} />
      ) : useEditorialStory ? (
        <EditorialStory sections={page.sections} locale={locale} />
      ) : (
        <section
          className="content-grid"
          aria-label={locale === "en" ? `Sections of ${page.title}` : `Seções de ${page.title}`}
        >
          {page.sections.map((section, sectionIndex) => {
            const isSequence = sequenceDiagram && sectionIndex === 0;
            const isFeatured = highlightFirstCard && sectionIndex === 0;
            return (
              <article
                key={section.heading}
                className={`content-card${isSequence ? " content-card--sequence" : ""}${isFeatured ? " content-card--featured" : ""}`}
              >
                <h2>{section.heading}</h2>
                <p>{section.text}</p>
                {section.bullets ? (
                  isSequence ? (
                    <ol
                      className="programacao-sequence"
                      aria-label={locale === "en" ? "Meeting sequence" : "Sequência da reunião"}
                    >
                      {section.bullets.map((bullet, index) => (
                        <li key={bullet}>
                          <span className="programacao-sequence-marker" aria-hidden="true">
                            <span className="programacao-sequence-number">{index + 1}</span>
                            <span className="programacao-sequence-icon">
                              <ProgramacaoStepIcon label={bullet} />
                            </span>
                          </span>
                          <span className="programacao-sequence-label">{bullet}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <ul>
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>{bullet}</li>
                      ))}
                    </ul>
                  )
                ) : null}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
