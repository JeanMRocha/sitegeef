import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import { redirect } from "next/navigation";
import { type Locale } from "@/lib/multilingual";
import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/admin/safe-supabase";
import { updateProfile, uploadAvatar } from "@/app/login/actions";
import { LgpdFormNotice } from "@/components/lgpd/lgpd-form-notice";
import { PublicHero } from "@/components/public-hero";
import { rotaUsaMenuIcones } from "@/lib/menu-icones";

type ProfilePageViewProps = {
  locale?: Locale;
};

function getInitials(value?: string | null) {
  if (!value) {
    return "GE";
  }

  const parts = value.trim().split(/\s+/).filter(Boolean);
  const initials = parts.slice(0, 2).map((part) => part[0]).join("");
  return (initials || value.slice(0, 2)).toUpperCase();
}

export async function ProfilePageView({ locale = "pt" }: Readonly<ProfilePageViewProps>) {
  noStore();

  const supabase = await createClient();

  const { data: { user } } = await withTimeout(
    supabase.auth.getUser() as Promise<any>,
    4500,
    { data: { user: null }, error: null } as any,
  );

  if (!user) {
    redirect("/login?next=/perfil");
  }

  const avatarUrl = (user.user_metadata?.avatar_url as string) || null;
  const nomeCompleto = (user.user_metadata?.full_name as string) || null;
  const siteRole = (user.app_metadata?.site_role as string) || null;
  const isAdmin = siteRole === "administrador";
  const roleLabel =
    locale === "en"
      ? isAdmin
        ? "Administrator"
        : siteRole || "public"
      : isAdmin
        ? "Administrador"
        : siteRole || "público";
  const displayName = nomeCompleto || (locale === "en" ? "User" : "Usuário");
  const initials = getInitials(displayName);

  return (
    <main className="profile-page-compact profile-page-modern profile-page--base">
      <PublicHero
        compact
        image="sede"
        title={displayName}
        subtitle={user.email ?? undefined}
        menuIcones={rotaUsaMenuIcones("/perfil")}
        action={
          avatarUrl ? (
            <img src={avatarUrl} alt="Avatar" className="profile-compact-avatar-img" width={56} height={56} />
          ) : (
            <span className="profile-compact-avatar-placeholder" aria-hidden="true">{initials}</span>
          )
        }
      />
      <div className="profile-compact-container profile-shell">
        <div className="profile-shell-grid">
          <section className="profile-shell-main">
            <div className="profile-section-heading">
              <span className="profile-section-kicker">
                {locale === "en" ? "Quick update" : "Atualização rápida"}
              </span>
              <h2>{locale === "en" ? "Basic data" : "Dados básicos"}</h2>
            </div>

            <div className="profile-compact-forms">
              <LgpdFormNotice
                text={
                  locale === "en"
                    ? "We use your data to update your profile and keep the user area secure."
                    : "Usamos seus dados para atualizar seu cadastro e manter a área do usuário segura."
                }
              />

              <form action={updateProfile} className="profile-compact-form">
                <div className="profile-form-field">
                  <label htmlFor="nome_completo">{locale === "en" ? "Full name" : "Nome Completo"}</label>
                  <div className="profile-form-row">
                    <input
                      id="nome_completo"
                      name="nome_completo"
                      type="text"
                      defaultValue={nomeCompleto || ""}
                      placeholder={locale === "en" ? "Your name" : "Seu nome"}
                      className="profile-form-input"
                    />
                    <button type="submit" className="profile-form-btn profile-form-btn-primary">
                      {locale === "en" ? "Save" : "Salvar"}
                    </button>
                  </div>
                </div>
              </form>

              <form action={uploadAvatar} className="profile-compact-form">
                <div className="profile-form-field">
                  <label htmlFor="avatar">{locale === "en" ? "Profile picture" : "Foto de Perfil"}</label>
                  <div className="profile-form-row">
                    <input
                      id="avatar"
                      name="avatar"
                      type="file"
                      accept="image/*"
                      className="profile-form-input"
                    />
                    <button type="submit" className="profile-form-btn profile-form-btn-secondary">
                      {locale === "en" ? "Upload" : "Upload"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </section>

          <aside className="profile-shell-aside">
            <div className="profile-summary-card profile-summary-card--highlight">
              <p className="profile-summary-kicker">
                {locale === "en" ? "Profile snapshot" : "Resumo do perfil"}
              </p>
              <h3>{displayName}</h3>
              <p>{user.email}</p>
              <div className="profile-chip-row">
                <span className="profile-chip">{roleLabel}</span>
                <span className="profile-chip">{user.user_metadata?.avatar_url ? (locale === "en" ? "Photo on" : "Foto ativa") : (locale === "en" ? "Photo missing" : "Foto ausente")}</span>
              </div>
            </div>

            <div className="profile-compact-info profile-compact-info--action">
              <Link href="/minha-area" className="profile-form-btn profile-form-btn-secondary profile-aside-link">
                {locale === "en" ? "Open user area" : "Abrir área do usuário"}
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
