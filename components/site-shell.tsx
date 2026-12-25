import Link from "next/link";
import { getMultilingualCopy, type Locale } from "@/lib/multilingual";
import { SiteHeader } from "@/components/site-header";
import { LgpdCookieBanner } from "@/components/lgpd/lgpd-cookie-banner";
import type { User } from "@supabase/supabase-js";
import { getPublicContactDataStatic } from "@/lib/site-contact-public";

type SiteShellProps = {
  locale: Locale;
  user: User | null;
  children: React.ReactNode;
};

function SocialFooterIcon({ label }: { label: string }) {
  const key = label.trim().toLowerCase();
  if (key.includes("instagram")) {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (key.includes("facebook")) {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 9h3V5h-3a4 4 0 0 0-4 4v3H7v4h3v5h4v-5h3l1-4h-4V9a1 1 0 0 1 1-1Z" />
      </svg>
    );
  }
  if (key.includes("youtube")) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
        <polygon points="10,9 15.5,12 10,15" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
    </svg>
  );
}

export async function SiteShell({ locale, user, children }: Readonly<SiteShellProps>) {
  const copy = getMultilingualCopy(locale);
  const contact = getPublicContactDataStatic();
  const userEmail = user?.email || null;
  const normalizedEmail = userEmail?.trim().toLowerCase() || null;
  const nomeCompleto = (user?.user_metadata?.full_name as string) || null;
  const avatarUrl = (user?.user_metadata?.avatar_url as string) || null;
  const appMetadata = (user?.app_metadata ?? {}) as Record<string, unknown>;
  const siteRole =
    typeof appMetadata.site_role === "string" ? appMetadata.site_role.trim().toLowerCase() : null;
  const hasAdminAccess =
    siteRole === "administrador" ||
    normalizedEmail === "contatogeef@gmail.com" ||
    normalizedEmail === "app.jmr@gmail.com";

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address.value)}`;

  return (
    <div className="site-shell">
      <SiteHeader
        locale={locale}
        key={user?.id ?? "anonymous"}
        userEmail={userEmail}
        nomeCompleto={nomeCompleto}
        avatarUrl={avatarUrl}
        hasAdminAccess={hasAdminAccess}
      />

      <LgpdCookieBanner locale={locale} />
      <div className="site-shell-main">{children}</div>

      <footer className="site-footer">
        <div className="site-footer-content">
          <Link href="/quem-somos" className="site-footer-brand">
            {contact.institutionName}
          </Link>

          <nav
            className="site-footer-icons"
            aria-label={locale === "en" ? "Contact, social networks and privacy" : "Contato, redes sociais e privacidade"}
          >
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="site-footer-icon-btn"
              title={contact.address.value}
              aria-label={`${locale === "en" ? "Address" : "Endereço"}: ${contact.address.value}`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
            </a>

            {contact.email && (
              <a
                href={contact.email.href || `mailto:${contact.email.value}`}
                className="site-footer-icon-btn"
                title={contact.email.value}
                aria-label={`${locale === "en" ? "Email" : "E-mail"}: ${contact.email.value}`}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2.5" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
              </a>
            )}

            {contact.phone && (
              <a
                href={contact.phone.href || `tel:${contact.phone.value.replace(/[^\d+]/g, "")}`}
                className="site-footer-icon-btn"
                title={contact.phone.value}
                aria-label={`${locale === "en" ? "Phone" : "Telefone"}: ${contact.phone.value}`}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
                </svg>
              </a>
            )}

            {contact.socials.map((social) => (
              <a
                key={social.href}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                className="site-footer-icon-btn"
                title={`${social.label}: ${social.display}`}
                aria-label={`${social.label}: ${social.display}`}
              >
                <SocialFooterIcon label={social.label} />
              </a>
            ))}

            <Link
              href="/privacidade"
              className="site-footer-icon-btn"
              title={`${copy.shell.footer.privacy} / ${copy.shell.footer.lgpd}`}
              aria-label={`${copy.shell.footer.privacy} / ${copy.shell.footer.lgpd}`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
