import { type ContentPage } from "@/lib/site-data";
import { type Locale } from "@/lib/multilingual";
import Link from "next/link";
import { IconMusic } from "@/components/icons";
import { BookIcon, GroupIcon, HeartIcon, MailIcon } from "@/components/site-icons";
import { EvangelhoLarGuide } from "@/components/evangelho-lar-guide";
import { EditorialStory } from "@/components/editorial-story";
import { PublicHero, type PublicHeroImageKey } from "@/components/public-hero";
import { rotaExibeBreadcrumb, rotaUsaMenuIcones } from "@/lib/menu-icones";

type ContentPageViewProps = {
  page: ContentPage;
  locale: Locale;
  slug: string;
  /**
   * Rota real da tela, quando difere de `/${slug}` (ex.: slug
   * "participe-doacoes" mora em /participe/doacoes). A decisão de
   * migrar continua só nas listas de lib/menu-icones.ts e
   * lib/site-header-overlay.ts — aqui entra só o fato da rota.
   */
  rota?: string;
  compactHero?: boolean;
  sequenceDiagram?: boolean;
};

function resolveHeroImage(slug: string): PublicHeroImageKey {
  if (slug.startsWith("participe")) return "acao";
  if (slug === "atividades" || slug === "estudos" || slug === "agenda" || slug === "programacao" || slug === "reuniao-publica-leitura") {
    return "salao";
  }
  if (slug === "quem-somos") return "fachada";
  return "fachada";
}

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
  rota: rotaProp,
  compactHero = false,
  sequenceDiagram = false,
}: Readonly<ContentPageViewProps>) {
  const isAgenda = slug === "agenda";
  // Corpo com efeitos sobre foto (cenas do EditorialStory, padrão de
  // Quem Somos — decisão de Jean, 26/12/2026): toda tela de conteúdo
  // com seção entra, inclusive as de uma seção só. Fora, documentado:
  // evangelho-no-lar (guia próprio), programacao (diagrama de
  // sequência) e agenda (quadro semanal, fatia própria).
  const useEditorialStory =
    slug !== "evangelho-no-lar" &&
    !sequenceDiagram &&
    !isAgenda &&
    page.sections.length >= 1;
  // Herói amplo (410–590px) só com 2+ cenas, como Quem Somos hoje.
  // Com uma cena, o herói segue compacto e o intro continua visível
  // nele — nenhum texto some na troca do corpo.
  const heroAmplo = useEditorialStory && page.sections.length >= 2;
  const heroImage = resolveHeroImage(slug);
  const rota = rotaProp ?? `/${slug}`;
  const migrada = rotaUsaMenuIcones(rota);
  const heroAction =
    slug === "evangelho-no-lar" ? (
      <Link className="content-hero-action" href="/evangelho-no-lar/guia">
        {locale === "en" ? "Let's do it together" : "Vamos fazer juntos"}
      </Link>
    ) : slug === "participe-voluntariado" && page.ctaHref && page.ctaLabel ? (
      <Link className="content-hero-action" href={page.ctaHref}>
        {page.ctaLabel}
      </Link>
    ) : undefined;

  return (
    <main className={`content-page${isAgenda ? " content-page--compact" : ""}${useEditorialStory ? " content-page--story" : " content-page--public-flow"}`}>
      <PublicHero
        image={heroImage}
        title={page.title}
        subtitle={page.summary || undefined}
        intro={!compactHero && !heroAmplo ? page.intro || undefined : undefined}
        breadcrumb={
          rotaExibeBreadcrumb(rota)
            ? {
                homeLabel: locale === "en" ? "Home" : "Início",
                currentLabel: page.title,
              }
            : undefined
        }
        action={heroAction}
        compact={!heroAmplo}
        menuIcones={migrada}
      />

      {slug === "evangelho-no-lar" ? (
        <EvangelhoLarGuide locale={locale} />
      ) : useEditorialStory ? (
        <EditorialStory sections={page.sections} locale={locale} slug={slug} />
      ) : (
        <section
          className="content-grid"
          aria-label={locale === "en" ? `Sections of ${page.title}` : `Seções de ${page.title}`}
        >
          {page.sections.map((section, sectionIndex) => {
            const isSequence = sequenceDiagram && sectionIndex === 0;
            return (
              <article
                key={section.heading}
                className={`content-card${isSequence ? " content-card--sequence" : ""}`}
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
