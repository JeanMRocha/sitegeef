import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans, Dancing_Script } from "next/font/google";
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
import "@/styles/site-header.css";

const headingFont = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-heading-next",
});

const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body-next",
});

const scriptFont = Dancing_Script({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-script-next",
});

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
      className={`${headingFont.variable} ${bodyFont.variable} ${scriptFont.variable}`}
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
