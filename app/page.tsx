import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMultilingualCopy } from "@/lib/multilingual";
import { getRequestLocale } from "@/lib/multilingual/server";
import { normalizeInternalPath } from "@/lib/security";
import { listFeaturedPublicLibraryBooks } from "@/lib/biblioteca/public-biblioteca";
import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/admin/safe-supabase";
import { HomeScheduleCarousel } from "@/components/home-schedule-carousel";
import { HandwrittenMotto } from "@/components/handwritten-motto";
import { HeroIconNav } from "@/components/hero-icon-nav";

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
  const isEn = locale === "en";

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

  const visualHighlights = [
    {
      href: "/quem-somos",
      image: "/images/geef/pioneiros-geef.jpg",
      position: "center 22%",
      title: isEn ? "About us" : "Quem somos",
      description: isEn ? "Mission, values and history." : "Missão, valores e história da casa.",
    },
    {
      href: "/agenda",
      image: "/images/geef/geef-salao-2026.jpg",
      position: "center 58%",
      title: isEn ? "Schedule" : "Agenda",
      description: isEn ? "Meetings, studies and gatherings." : "Reuniões públicas, estudos e encontros.",
    },
    {
      href: "/noticias",
      image: "/images/geef/acao-fraterna.jpg",
      position: "center 28%",
      title: isEn ? "News & Events" : "Notícias e Eventos",
      description: isEn ? "Announcements and upcoming events." : "Comunicados, campanhas e eventos da casa.",
    },
  ];

  return (
    <main className="home-main">
      <section className="story-hero story-hero--home" aria-label={copy.home.title}>
        <img
          src="/images/geef/geef-fachada-2026.jpg"
          alt=""
          className="story-hero-bg"
          style={{ objectPosition: "center 30%" }}
          aria-hidden="true"
        />
        <div className="story-hero-overlay" aria-hidden="true" />
        <div className="story-hero-inner story-hero-inner--split">
          <div className="story-hero-copy">
            <h1>{copy.home.title}</h1>
            <HandwrittenMotto
              text={copy.home.motto.text}
              attribution={copy.home.motto.attribution}
            />
            <HeroIconNav />
          </div>

          <HomeScheduleCarousel locale={locale} />
        </div>
      </section>

      <section className="section home-discover" aria-label={isEn ? "Explore GEEF" : "Explore o GEEF"}>
        <div className="home-discover-visuals">
          {visualHighlights.map((item) => (
            <Link key={item.href} href={item.href} className="home-visual-tile">
              <img
                src={item.image}
                alt=""
                className="home-visual-tile-img"
                style={{ objectPosition: item.position }}
                aria-hidden="true"
              />
              <div className="home-visual-tile-overlay" aria-hidden="true" />
              <div className="home-visual-tile-body">
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {recentNews.length > 0 && (
        <section className="section" aria-labelledby="home-news-title">
          <div className="section-heading">
            <h2 id="home-news-title">
              {isEn ? "Recent news" : "Últimas notícias"}
            </h2>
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
                  {refDate && (
                    <span className="book-feature-tag">
                      {new Date(refDate).toLocaleDateString(isEn ? "en-US" : "pt-BR")}
                    </span>
                  )}
                  <h3>{item.titulo}</h3>
                  {excerpt && <p>{excerpt}</p>}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {featuredBooks.length > 0 && (
        <section className="section" aria-labelledby="featured-library-title">
          <div className="section-heading">
            <h2 id="featured-library-title">
              {isEn ? "Library" : "Biblioteca"}
            </h2>
            <Link href="/biblioteca/livros" className="button button-secondary">
              {isEn ? "Browse catalog" : "Ver catálogo"}
            </Link>
          </div>
          <div className="feature-grid feature-grid--books">
            {featuredBooks.map((book) => (
              <Link
                key={book.id}
                href={`/biblioteca/livros/${book.id}`}
                className="feature-card book-feature-card"
              >
                <h3>{book.titulo}</h3>
                <p>{book.autor || (isEn ? "Author not informed" : "Autoria não informada")}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
