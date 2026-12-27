export type AdminShellArea =
  | "painel" | "perfil" | "geef" | "pessoas" | "reuniao-publica"
  | "biblioteca" | "financeiro" | "governanca" | "documentos"
  | "operacao" | "sistema";

export type AdminShellAreaItem = { key: AdminShellArea; label: string; shortLabel?: string; note: string };

export const ADMIN_SHELL_AREAS: AdminShellAreaItem[] = [
  { key: "painel", label: "Painel", note: "Resumo" }, { key: "perfil", label: "Perfil", note: "Conta e acesso" },
  { key: "geef", label: "Geef", note: "Gestão da instituição" }, { key: "pessoas", label: "Tarefeiros", note: "Pessoas, vínculos e funções" },
  { key: "reuniao-publica", label: "Reunião pública", shortLabel: "Reunião", note: "Avisos da reunião, apresentação e músicas" },
  { key: "biblioteca", label: "Biblioteca", note: "Acervo, empréstimos e leitores" },
  { key: "financeiro", label: "Financeiro", note: "Contas, lançamentos e patrimônio" },
  { key: "governanca", label: "Governança", note: "Gestão e direção" }, { key: "documentos", label: "Documentos", note: "LGPD e registros" },
  { key: "operacao", label: "Operação", note: "Rotinas do dia a dia" }, { key: "sistema", label: "Sistema", note: "Saúde e suporte" },
];

export const ADMIN_SHELL_TOP_AREAS = ADMIN_SHELL_AREAS.filter((item) => item.key !== "perfil");
// Redistribuição (Jean, 27/12/2026): a lateral é o menu
// principal de verdade, com mais grupos — Biblioteca e
// Financeiro saem de dentro de Operação e Sistema volta do
// perfil para grupo próprio. Perfil é só conta, nunca grupo
// do menu principal.
export const ADMIN_SHELL_LATERAL_AREAS = ADMIN_SHELL_AREAS.filter(
  (item) => item.key !== "perfil",
);
export const ADMIN_SHELL_ROUTES: Record<AdminShellArea, string> = {
  painel: "/admin/painel", perfil: "/admin/perfil", geef: "/admin/geef", pessoas: "/admin/pessoas",
  "reuniao-publica": "/admin/reuniao-publica", biblioteca: "/admin/operacao/biblioteca",
  financeiro: "/admin/operacao/financeiro", governanca: "/admin/governanca", documentos: "/admin/documentos",
  operacao: "/admin/operacao", sistema: "/admin/sistema",
};

const BIBLIOTECA_PREFIXES = ["/admin/biblioteca", "/admin/operacao/biblioteca"];
const FINANCEIRO_PREFIXES = ["/admin/financeiro", "/admin/patrimonio", "/admin/operacao/financeiro", "/admin/operacao/patrimonio"];
const OPERACAO_PREFIXES = ["/admin/operacao", "/admin/atendimento", "/admin/livraria", "/admin/apse", "/admin/comunicacao", "/admin/escalas", "/admin/evangelizacao", "/admin/juventude", "/admin/estudos", "/admin/reunioes-virtuais", "/admin/planejamento", "/admin/notificacoes", "/admin/relatorios", "/admin/mediunidade", "/admin/palestrantes"];
const SISTEMA_PREFIXES = ["/admin/observability", "/admin/migrations", "/admin/idiomas", "/admin/fix-usuarios", "/admin/sistema"];

function normalizePathname(pathname?: string | null) { return !pathname ? "" : pathname !== "/" ? pathname.replace(/\/+$/, "") : pathname; }
function matchesAnyPrefix(pathname: string, prefixes: string[]) { return prefixes.some((prefix) => pathname.startsWith(prefix)); }

export function getAdminShellAreaFromPath(pathname?: string | null): AdminShellArea {
  const normalizedPath = normalizePathname(pathname);
  if (!normalizedPath || normalizedPath === "/admin" || normalizedPath.startsWith("/admin/painel")) return "painel";
  if (normalizedPath.startsWith("/admin/perfil") || normalizedPath.startsWith("/perfil") || normalizedPath.startsWith("/minha-area")) return "perfil";
  if (normalizedPath.startsWith("/admin/reuniao-publica") || normalizedPath.startsWith("/admin/instituicao/musicas")) return "reuniao-publica";
  if (normalizedPath.startsWith("/admin/geef") || normalizedPath.startsWith("/admin/instituicao") || normalizedPath.startsWith("/admin/departamentos")) return "geef";
  if (normalizedPath.startsWith("/admin/governanca")) return "governanca";
  if (normalizedPath.startsWith("/admin/documentos") || normalizedPath.startsWith("/admin/lgpd")) return "documentos";
  if (normalizedPath.startsWith("/admin/pessoas") || normalizedPath.startsWith("/admin/usuarios") || normalizedPath.startsWith("/admin/funcoes")) return "pessoas";
  if (matchesAnyPrefix(normalizedPath, BIBLIOTECA_PREFIXES)) return "biblioteca";
  if (matchesAnyPrefix(normalizedPath, FINANCEIRO_PREFIXES)) return "financeiro";
  if (matchesAnyPrefix(normalizedPath, OPERACAO_PREFIXES)) return "operacao";
  if (matchesAnyPrefix(normalizedPath, SISTEMA_PREFIXES)) return "sistema";
  return "painel";
}
