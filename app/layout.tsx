import type { Metadata } from "next";
// Pinned, self-hosted font files bundled by Next.js (SIL OFL 1.1).
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/dancing-script/500.css";
import "@fontsource/dancing-script/600.css";
import { SiteShell } from "@/components/site-shell";
import { ThemeProvider } from "@/lib/theme/theme-provider";
import { createClient } from "@/lib/supabase/server";
import { UserPersistenceWrapper } from "@/components/user-persistence-wrapper";
import { NotificationProvider } from "@/components/providers/NotificationProvider";
import { ToastContainer } from "@/components/ui/toast-notification";
import { MusicaDisplayRouteSync } from "@/components/musica-display-route-sync";
import { getHtmlLang } from "@/lib/multilingual";
import { getRequestLocale } from "@/lib/multilingual/server";
import { withTimeout } from "@/lib/admin/safe-supabase";
import "@/styles/theme.css";
import "@/styles/globals.css";
import "@/styles/menu-icones.css";
import "@/styles/site-header.css";
import "@/styles/story-cenas.css";
import "@/styles/lista-sobre-foto.css";
import "@/styles/login.css";
import "@/styles/area-interna.css";
import "@/styles/carrossel-indicadores.css";
import "@/styles/programacao-mobile.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();

  return {
    title: "GEEF",
    description:
      locale === "en"
        ? "Public site of Grupo Espírita Elias Francis."
        : "Site público do Grupo Espírita Elias Francis.",
    icons: {
      icon: "/favicon.png",
      shortcut: "/favicon.png",
      apple: "/favicon.png",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getRequestLocale();
  const client = await createClient();
  const authResult = await withTimeout(
    client.auth.getUser() as Promise<any>,
    4500,
    { data: { user: null }, error: null } as any,
  );
  const user = authResult.data.user;

  return (
    <html
      lang={getHtmlLang(locale)}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function () {
  try {
    var saved = localStorage.getItem('geef-theme');
    var theme = saved === 'dark' ? 'dark' : 'light';
    window.__GEEF_THEME__ = theme;
    var root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  } catch (e) {}
})();`,
          }}
        />
      </head>
      <body>
        <ThemeProvider>
          <NotificationProvider>
            <MusicaDisplayRouteSync />
            <UserPersistenceWrapper user={user}>
              <SiteShell locale={locale} user={user}>
                {children}
              </SiteShell>
            </UserPersistenceWrapper>
          </NotificationProvider>
        </ThemeProvider>
        <ToastContainer />
      </body>
    </html>
  );
}
