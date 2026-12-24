import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarIcon, GroupIcon, HeartIcon, MailIcon, ShieldIcon } from "@/components/site-icons";
import { getMultilingualCopy } from "@/lib/multilingual";
import { getRequestLocale } from "@/lib/multilingual/server";
import { normalizeInternalPath } from "@/lib/security";
import { getPublicContactDataStatic } from "@/lib/site-contact-public";
import { listFeaturedPublicLibraryBooks } from "@/lib/biblioteca/public-biblioteca";
import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/admin/safe-supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getMultilingualCopy(locale);

  return {
    title: `GEEF | ${copy.home.title}`,
    description: copy.home.lead,
  };
}

type HomePageProps = {
  searchParams?: Promise<{
    code?: string;
    next?: string;
  }>;
};

type PublicacaoPreview = {
  id: string;
  titulo: string;
  tipo?: string | null;
  conteudo?: string | null;
  publicado_em?: string | null;
  criado_em?: string | null;
};

const iconMap = {
  group: GroupIcon,
  calendar: CalendarIcon,
  heart: HeartIcon,
  mail: MailIcon,
  privacy: ShieldIcon,
};

async function listRecentPublicNews(limit = 3): Promise<PublicacaoPreview[]> {
  try {
    const supabase = await createClient();
    const queryPromise = supabase
      .from("publicacoes")
      .select("id, titulo, tipo, conteudo, publicado_em, criado_em")
      .eq("status", "publicado")
      .order("publicado_em", { ascending: false, nullsFirst: false })
      .order("criado_em", { ascending: false })
      .limit(limit);

    const result = await withTimeout(
      queryPromise as unknown as Promise<{ data: PublicacaoPreview[] | null; error: unknown }>,
      2500,
      { data: [], error: null },
    );
    return Array.isArray(result.data) ? result.data : [];
  } catch {
    return [];
  }
}

export default async function Home({ searchParams }: HomePageProps) {
  const locale = await getRequestLocale();
  const copy = getMultilingualCopy(locale);
  const resolvedSearchParams = await searchParams;
  const authCode = resolvedSearchParams?.code;
  const contact = getPublicContactDataStatic();
  const [featuredBooks, recentNews] = await Promise.all([
    listFeaturedPublicLibraryBooks(6),
    listRecentPublicNews(3),
  ]);

  if (authCode) {
    const nextUrl = normalizeInternalPath(resolvedSearchParams?.next, "/minha-area");
    const search = new URLSearchParams({
      code: authCode,
      next: nextUrl,
    });

    redirect(`/auth/callback?${search.toString()}`);
  }

  return (
    <main className="home-main">
      <section className="hero" aria-label={copy.home.title}>
        <div className="hero-copy">
          <p className="eyebrow">
            {locale === "en"
              ? "Spiritist House · Study, Welcome & Charity"
              : "Casa de Estudo, Acolhimento e Caridade"}
          </p>
          <h1>{copy.home.title}</h1>
          <p className="hero-lead">{copy.home.lead}</p>

          <blockquote className="hero-motto">
            <span>{copy.home.motto.text}</span>
            <em>{copy.home.motto.attribution}</em>
          </blockquote>

          <div className="hero-actions">
            <Link href="/reuniao-publica/programacao" className="button button-primary">
              {locale === "en" ? "Join the next meeting" : "Participar da próxima reunião"}
              <span aria-hidden="true">→</span>
            </Link>
            <Link href="/quem-somos" className="button button-secondary">
              {locale === "en" ? "Meet GEEF" : "Conheça a casa"}
            </Link>
          </div>
        </div>

        <aside className="hero-visual" aria-label={locale === "en" ? "Weekly gatherings" : "Encontros da casa"}>
          <div className="hero-panel">
            <div className="hero-panel-top">
              <span className="pill pill-primary">
                {locale === "en" ? "Weekly rhythm" : "Encontros semanais"}
              </span>
              <span className="pill">{locale === "en" ? "Open doors" : "Entrada aberta"}</span>
            </div>
            <h2>{locale === "en" ? "Upcoming gatherings" : "Próximos encontros"}</h2>
            <p>
              {locale === "en"
                ? "Simple, serene spaces for study, fraternal dialogue, and prayer."
                : "Um espaço sereno para estudo, reflexão, prece e convivência fraterna."}
            </p>
            <ul className="hero-panel-list">
              <li>
                <span className="mini-dot" aria-hidden="true" />
                <div>
                  <strong>{locale === "en" ? "Public Meeting" : "Reunião Pública"}</strong>
                  <span>{locale === "en" ? "Thursdays · Lecture & passes" : "Quintas-feiras · Palestra e passes"}</span>
                </div>
              </li>
              <li>
                <span className="mini-dot" aria-hidden="true" />
                <div>
                  <strong>{locale === "en" ? "Doctrinal Study" : "Estudos Doutrinários"}</strong>
                  <span>{locale === "en" ? "Tuesdays · Open study groups" : "Terças-feiras · Grupos de estudo"}</span>
                </div>
              </li>
              <li>
                <span className="mini-dot" aria-hidden="true" />
                <div>
                  <strong>{locale === "en" ? "Gospel at Home" : "Evangelho no Lar"}</strong>
                  <span>{locale === "en" ? "Guided online companion" : "Guia simples para fazer em casa"}</span>
                </div>
              </li>
            </ul>
            <div className="hero-panel-links">
              <Link href="/reuniao-publica/escalas">
                {locale === "en" ? "View schedule" : "Ver escalas"} <span aria-hidden="true">→</span>
              </Link>
              <Link href="/evangelho-no-lar">
                {locale === "en" ? "Gospel guide" : "Evangelho no Lar"} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </aside>
      </section>

      <section className="section" aria-labelledby="home-quicklinks-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{locale === "en" ? "Explore" : "Explore o GEEF"}</p>
            <h2 id="home-quicklinks-title">
              {locale === "en" ? "How can we welcome you today?" : "Por onde você gostaria de começar?"}
            </h2>
          </div>
        </div>
        <div className="feature-grid">
          {copy.home.quickLinks.map((card, index) => {
            const Icon = iconMap[card.icon];
            return (
              <Link
                key={card.href}
                href={card.href}
                className={`feature-card${index === 0 ? " feature-card--accent" : ""}`}
              >
                <div className="feature-card-top">
                  <Icon className="feature-icon" />
                  <span className="feature-card-arrow" aria-hidden="true">→</span>
                </div>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {featuredBooks.length > 0 && (
        <section className="section" aria-labelledby="featured-library-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{locale === "en" ? "Library" : "Biblioteca"}</p>
              <h2 id="featured-library-title">
                {locale === "en" ? "Featured books" : "Livros em destaque"}
              </h2>
            </div>
            <Link href="/biblioteca/livros" className="button button-secondary">
              {locale === "en" ? "Browse the catalog" : "Ver catálogo completo"}
            </Link>
          </div>
          <div className="feature-grid feature-grid--books">
            {featuredBooks.map((book) => (
              <Link
                key={book.id}
                href={`/biblioteca/livros/${book.id}`}
                className="feature-card book-feature-card"
              >
                <div className="book-feature-meta">
                  <span className="book-feature-tag">
                    {locale === "en" ? "GEEF Collection" : "Acervo GEEF"}
                  </span>
                  <span className="feature-card-arrow" aria-hidden="true">→</span>
                </div>
                <h3>{book.titulo}</h3>
                <p>{book.autor || (locale === "en" ? "Author not informed" : "Autoria não informada")}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {recentNews.length > 0 && (
        <section className="section" aria-labelledby="home-news-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{locale === "en" ? "News & Events" : "Notícias e Eventos"}</p>
              <h2 id="home-news-title">
                {locale === "en" ? "What is happening at GEEF" : "Acontecimentos recentes da casa"}
              </h2>
            </div>
            <Link href="/noticias" className="button button-secondary">
              {locale === "en" ? "View all news" : "Ver todas as notícias"}
            </Link>
          </div>
          <div className="feature-grid">
            {recentNews.map((item) => {
              const refDate = item.publicado_em ?? item.criado_em;
              const excerpt = item.conteudo
                ? item.conteudo.length > 140
                  ? `${item.conteudo.slice(0, 140).trim()}…`
                  : item.conteudo
                : null;
              return (
                <Link key={item.id} href="/noticias" className="feature-card news-preview-card">
                  <div className="feature-card-top">
                    <span className="book-feature-tag">
                      {item.tipo || (locale === "en" ? "News" : "Notícia")}
                      {refDate ? ` · ${new Date(refDate).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR")}` : ""}
                    </span>
                    <span className="feature-card-arrow" aria-hidden="true">→</span>
                  </div>
                  <h3>{item.titulo}</h3>
                  {excerpt && <p>{excerpt}</p>}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="section" aria-labelledby="contact-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{locale === "en" ? "Visit & Contact" : "Visite ou fale conosco"}</p>
            <h2 id="contact-title">{copy.home.contactTitle}</h2>
          </div>
        </div>

        <div className="contact-grid">
          <article className="contact-card">
            <h3>{locale === "en" ? "Address" : "Endereço"}</h3>
            <p>{contact.address.value}</p>
            <div className="contact-card-cta">
              <Link href="/contato" className="contact-inline-link">
                {locale === "en" ? "See map & hours" : "Ver mapa e horários"} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
          <article className="contact-card">
            <h3>{locale === "en" ? "Connections" : "Conexões"}</h3>
            <ul className="contact-list">
              <li>
                <a href={contact.email?.href || `mailto:${contact.email?.value || ""}`}>
                  {contact.email?.value || "E-mail institucional"}
                </a>
              </li>
              <li>
                <a href={contact.phone?.href || `tel:${contact.phone?.value?.replace(/[^\d+]/g, "") || ""}`}>
                  {contact.phone?.value || "Telefone institucional"}
                </a>
              </li>
              <li>
                <Link href="/contato">
                  {locale === "en" ? "See all official channels" : "Ver canais oficiais"}
                </Link>
              </li>
              {contact.socials.slice(0, 3).map((social) => (
                <li key={social.href}>
                  <a href={social.href} target="_blank" rel="noreferrer">
                    {social.label}: {social.display}
                  </a>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>
    </main>
  );
}
