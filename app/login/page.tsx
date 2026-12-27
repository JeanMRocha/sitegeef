import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { MenuIcones } from "@/components/menu-icones";
import { getMultilingualCopy } from "@/lib/multilingual";
import { getRequestLocale } from "@/lib/multilingual/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getMultilingualCopy(locale);

  return {
    title: `GEEF | ${copy.login.title}`,
    description: copy.login.lead,
  };
}

type LoginPageProps = {
  searchParams?: Promise<{
    next?: string;
    popup?: string;
    error?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const locale = await getRequestLocale();
  const copy = getMultilingualCopy(locale);
  const resolvedSearchParams = await searchParams;
  const isPopup = resolvedSearchParams?.popup === "1";
  const nextUrl = resolvedSearchParams?.next || "/minha-area";
  const initialError = resolvedSearchParams?.error === "not_allowed"
    ? (locale === "en" ? "This email is not authorized to access GEEF." : "Este email não está autorizado para acessar o GEEF.")
    : resolvedSearchParams?.error === "session_expired"
      ? (locale === "en" ? "Your session expired. Sign in again to continue." : "Sua sessão expirou. Entre de novo para continuar.")
      : undefined;

  return (
    <main className={`login-page login-page--immersive login-page--compacta${isPopup ? " login-page-popup" : ""}`}>
      <img
        src="/images/geef/geef-fachada-2026.jpg"
        alt=""
        className="login-page-bg"
        aria-hidden="true"
      />
      <div className="login-page-overlay" aria-hidden="true" />

      {!isPopup && (
        <div className="login-menu-topo">
          <MenuIcones posicao="topo" />
        </div>
      )}

      <div className="login-modal login-modal--glass">
        <div className="login-modal-head">
          <h1>{copy.login.title}</h1>

          <Link href="/" className="login-close-link" aria-label={locale === "en" ? "Close login" : "Fechar login"}>
            ×
          </Link>
        </div>

        <LoginForm locale={locale} nextUrl={nextUrl} initialError={initialError} />

        <p className="login-footer">
          <Link href="/estatuto-e-regras">
            {locale === "en" ? "Statute and Participation Rules" : "Estatuto e Regras de Participação"}
          </Link>
        </p>
      </div>
    </main>
  );
}
