// Rótulos sem emoji (Jean, 27/12/2026): os ícones vêm do
// registro único (components/site-icons.tsx) no menu do perfil.
// Perfil só conta (Jean, 27/12/2026): Painel e Sistema são
// grupos da lateral; aqui ficam Perfil, Minha área e Ver site
// (Sair e idioma/tema seguem no menu do usuário).
export const ADMIN_USER_MENU_LINKS = [
  { href: "/perfil", label: "Perfil" },
  { href: "/minha-area", label: "Minha área" },
  { href: "/", label: "Ver site" },
] as const;

export const ADMIN_USER_LOGOUT_LINK = { href: "/logout", label: "Sair" } as const;
