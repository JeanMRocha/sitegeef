// Rótulos sem emoji (Jean, 27/12/2026): os ícones vêm do
// registro único (components/site-icons.tsx) no menu do perfil.
export const ADMIN_USER_MENU_LINKS = [
  { href: "/perfil", label: "Perfil" },
  { href: "/minha-area", label: "Minha área" },
  { href: "/admin/painel", label: "Painel" },
  { href: "/", label: "Ver site" },
] as const;

export const ADMIN_USER_LOGOUT_LINK = { href: "/logout", label: "Sair" } as const;
