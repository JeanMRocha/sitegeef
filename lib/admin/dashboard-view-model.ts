import { formatarDataLonga, getNomeMes, getProximaQuinta } from "@/lib/escalas/datas";
import type { AdminDashboardSummary } from "@/lib/admin/dashboard";

export type AdminDashboardCard = {
  label: string;
  value: number;
  /** Destino ao tocar na cápsula do carrossel. */
  href: string;
  note: string;
  /** Pendência pede atenção mesmo zerado (escala sem publicar). */
  pendencia?: boolean;
};

export type AdminDashboardViewModel = {
  summaryCards: AdminDashboardCard[];
  monthLabel: string;
  nextMeetingLabel: string;
  scale: { title: string; description: string };
};

export function createAdminDashboardViewModel(summary: AdminDashboardSummary): AdminDashboardViewModel {
  const escalaStatus = summary.escalaMesAtual?.status;
  const scale = escalaStatus === "publicada"
    ? { title: "Publicada", description: "A escala atual já está visível." }
    : escalaStatus === "revisada"
      ? { title: "Em revisão", description: "A escala atual ainda precisa de atenção." }
      : escalaStatus
        ? { title: "Rascunho", description: "A escala atual ainda precisa de atenção." }
        : { title: "Sem escala", description: "Nenhuma escala criada para este mês." };

  return {
    summaryCards: [
      { label: "Tarefeiros ativos", value: summary.totalPessoas, href: "/admin/pessoas", note: "Cadastro e vínculo" },
      { label: "Funções", value: summary.totalFuncoes, href: "/admin/pessoas/funcoes", note: "Estrutura de serviço" },
      { label: "Temas doutrinários", value: summary.totalTemas, href: "/admin/funcoes/temas", note: "Palestras e estudos" },
      {
        label: "Escalas publicadas",
        value: summary.totalEscalasPublicadas,
        href: "/admin/operacao/escalas",
        note: scale.title === "Publicada" ? "Escala do mês no ar" : `Escala do mês: ${scale.title.toLowerCase()}`,
        pendencia: scale.title !== "Publicada",
      },
    ],
    monthLabel: `${getNomeMes(summary.mesAtual)} / ${summary.anoAtual}`,
    nextMeetingLabel: formatarDataLonga(getProximaQuinta()),
    scale,
  };
}
