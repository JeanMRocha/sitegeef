import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EnsureUserSystem } from "@/components/ensure-user-system";
import { LgpdRequestModal } from "@/components/lgpd/lgpd-request-modal";
import { getCachedUserArea } from "@/lib/areas/user-area";
import { getRequestLocale } from "@/lib/multilingual/server";
import { createClient } from "@/lib/supabase/server";
import {
  assinarTermoDigital,
  atualizarMinhaTarefaStatus,
  salvarOuEnviarCandidaturaTarefeiro,
  submitTitularRequest,
} from "./actions";

type EmprestimoArea = {
  id: string;
  prazo_devolucao?: string | null;
  exemplares?: {
    codigo?: string | null;
    obra?: {
      titulo?: string | null;
      autor?: string | null;
    } | null;
  } | null;
};

type ReservaArea = {
  id: string;
  criado_em?: string | null;
  posicao_fila?: number | null;
  obras?: {
    titulo?: string | null;
    autor?: string | null;
  } | null;
};

type PedidoArea = {
  id: string;
  request_type?: "acesso" | "correcao" | "revogacao" | "eliminacao" | string | null;
  status?: string | null;
  resolvido_em?: string | null;
  created_at?: string | null;
};

type MovimentoArea = {
  id: string;
  tipo?: string | null;
  criado_em?: string | null;
  produtos_livraria?: {
    titulo?: string | null;
  } | null;
};

type EscalaArea = {
  id: string;
  funcoes?: {
    nome?: string | null;
  } | null;
  reunioes?: {
    data?: string | null;
  } | null;
};

type VoluntariadoArea = {
  id: string;
  servico?: string | null;
  horarios?: string | null;
};

type ConsentimentoArea = {
  id: string;
  finalidade?: string | null;
  data_consentimento?: string | null;
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();

  return {
    title: locale === "en" ? "My Area | GEEF" : "Minha Área",
  };
}

async function MinhaAreaContent() {
  const locale = await getRequestLocale();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/minha-area");
  }

  const { usuario, pessoa, siteRole, hasAdminAccess, emprestimos, reservas, movimentosLivraria, escalas, voluntariados, consentimentos, pedidosTitular } =
    await getCachedUserArea(user.id);

  type TarefaAtribuida = {
    id: string;
    titulo: string;
    descricao?: string | null;
    prioridade: string;
    status: string;
    prazo?: string | null;
    departamentos?: { nome?: string | null } | Array<{ nome?: string | null }> | null;
  };
  let minhasTarefas: TarefaAtribuida[] = [];
  if (pessoa?.id) {
    const { data: tarefasData } = await supabase
      .from("tarefas_institucionais")
      .select("id, titulo, descricao, prioridade, status, prazo, departamentos(nome)")
      .eq("atribuida_para_pessoa_id", pessoa.id)
      .order("criado_em", { ascending: false })
      .limit(20);
    minhasTarefas = (tarefasData ?? []) as TarefaAtribuida[];
  }

  type DocumentoModelo = {
    id: string;
    codigo?: string | null;
    tipo: string;
    titulo: string;
    versao?: string | null;
    conteudo?: string | null;
  };
  type TermoAssinadoRow = {
    id: string;
    modelo_id?: string | null;
    data_assinatura?: string | null;
    validade?: string | null;
    versao_modelo?: string | null;
    status?: string | null;
  };
  let modelosTermos: DocumentoModelo[] = [];
  let meusTermosAssinados: TermoAssinadoRow[] = [];
  if (pessoa?.id) {
    const [modelosRes, assinadosRes] = await Promise.all([
      supabase
        .from("documentos_modelo")
        .select("id, codigo, tipo, titulo, versao, conteudo")
        .eq("ativo", true)
        .eq("exige_assinatura", true)
        .order("titulo"),
      supabase
        .from("termos_assinados")
        .select("id, modelo_id, data_assinatura, validade, versao_modelo, status")
        .eq("pessoa_id", pessoa.id)
        .eq("status", "ativo")
        .order("criado_em", { ascending: false }),
    ]);
    modelosTermos = (modelosRes.data ?? []) as DocumentoModelo[];
    meusTermosAssinados = (assinadosRes.data ?? []) as TermoAssinadoRow[];
  }

  type RegrasTarefeiro = {
    meses_minimos_frequentador: number;
    estudos_minimos_periodo: number;
    periodo_estudos_meses: number;
    prazo_sindicancia_dias: number;
    dia_estudo_referencia: string;
  };
  type CandidaturaTarefeiroRow = {
    id: string;
    status: string;
    respostas_guiadas?: {
      motivacao?: string;
      disponibilidade?: string;
      participa_estudo_terca?: string;
    } | null;
    departamento_id?: string | null;
    funcao_ids?: string[] | null;
    usa_rotina_especial?: boolean | null;
    prazo_analise_em?: string | null;
    meses_frequentador_apurado?: number | null;
    presencas_estudo_apuradas?: number | null;
    criterios_atendidos?: boolean | null;
    decisao_motivo?: string | null;
    decisao_regras_referencia?: string | null;
  };
  type CandidaturaEventoRow = {
    id: string;
    status_novo: string;
    motivo?: string | null;
    regras_referencia?: string | null;
    criado_em: string;
  };

  let regrasTarefeiro: RegrasTarefeiro | null = null;
  let minhaCandidatura: CandidaturaTarefeiroRow | null = null;
  let candidaturaEventos: CandidaturaEventoRow[] = [];
  let deptsJornada: Array<{ id: string; nome: string; codigo_feb?: string | null }> = [];
  let funcoesJornada: Array<{ id: string; nome: string; rotina_especial?: boolean | null }> = [];

  if (pessoa?.id) {
    const [regrasRes, candRes, deptsRes, funcoesRes] = await Promise.all([
      supabase.from("geef_regras_tarefeiro").select("*").eq("id", true).maybeSingle(),
      supabase
        .from("candidaturas_tarefeiro")
        .select("*")
        .eq("user_id", user.id)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("departamentos").select("id, nome, codigo_feb").eq("ativo", true).order("base_feb", { ascending: false }).order("ordem_exibicao", { ascending: true }).order("nome"),
      supabase.from("funcoes").select("id, nome, rotina_especial").eq("ativo", true).order("nome"),
    ]);
    regrasTarefeiro = (regrasRes.data ?? null) as RegrasTarefeiro | null;
    minhaCandidatura = (candRes.data ?? null) as CandidaturaTarefeiroRow | null;
    deptsJornada = deptsRes.data ?? [];
    funcoesJornada = funcoesRes.data ?? [];
    if (minhaCandidatura?.id) {
      const { data: evData } = await supabase
        .from("candidatura_tarefeiro_eventos")
        .select("id, status_novo, motivo, regras_referencia, criado_em")
        .eq("candidatura_id", minhaCandidatura.id)
        .order("criado_em", { ascending: false });
      candidaturaEventos = (evData ?? []) as CandidaturaEventoRow[];
    }
  }
  const emprestimosTyped = emprestimos as EmprestimoArea[];
  const reservasTyped = reservas as ReservaArea[];
  const movimentosTyped = movimentosLivraria as MovimentoArea[];
  const escalasTyped = escalas as EscalaArea[];
  const voluntariadosTyped = voluntariados as VoluntariadoArea[];
  const consentimentosTyped = consentimentos as ConsentimentoArea[];
  const pedidosTitularTyped = pedidosTitular as PedidoArea[];

  const today = new Date().toISOString().split("T")[0];
  const emprestimosVencidos = emprestimosTyped.filter((e) => (e.prazo_devolucao ?? "") < today);
  const emprestimosAtivos = emprestimosTyped.filter((e) => (e.prazo_devolucao ?? "") >= today);
  const copy =
    locale === "en"
      ? {
          eyebrow: "User area",
          title: "My Area",
          subtitle:
            "Centralized access to personal data, library, books, schedules, volunteering and consents.",
          summary: [
            ["Active loans", "Library"],
            ["Reservations", "Waiting list"],
            ["Movements", "Bookshop"],
            ["Schedules", "Appointments"],
            ["Services", "Volunteering"],
            ["LGPD", "Consents"],
          ],
          personalData: "Personal data",
          privacy: "Privacy",
          rights: "Access, correction, consent revocation and information on use.",
          process: "Use the privacy page or contact the house through the official channel.",
          policy: "Read privacy policy",
          details: "More details",
          download: "Export my data",
          requestTitle: "Data subject request",
          requestLead:
            "If you want to review, correct or request revocation, send a short request here. The record goes to the responsible team.",
          requestType: "Request type",
          requestTypes: {
            acesso: "Access to data",
            correcao: "Correct data",
            revogacao: "Consent revocation",
            eliminacao: "Deletion when applicable",
          },
          detailsLabel: "Optional details",
          detailsPlaceholder: "If you want, briefly explain your request.",
          send: "Send request",
          recent: "Recent requests",
          lib: "Library",
          overdue: "Overdue loans",
          activeLoans: "Active loans",
          dueIn: "Due in",
          returnsIn: "Returns in",
          queue: "Queue position",
          noActive: "No active loan or reservation",
          movements: "Bookshop",
          schedules: "Schedules",
          volunteering: "Volunteering",
          consents: "LGPD consents",
          consented: "Consented on",
          noPersonalData: "No personal data available",
          roleAdmin: "Administrator",
          rolePublic: "Public user",
        }
      : {
          eyebrow: "Área do usuário",
          title: "Minha Área",
          subtitle:
            "Centralizada para consultar dados pessoais, biblioteca, livraria, escalas, voluntariado e consentimentos.",
          summary: [
            ["Empréstimos ativos", "Biblioteca"],
            ["Reservas", "Fila de espera"],
            ["Movimentos", "Livraria"],
            ["Escalas", "Compromissos"],
            ["Serviços", "Voluntariado"],
            ["LGPD", "Consentimentos"],
          ],
          personalData: "Dados pessoais",
          privacy: "Privacidade",
          rights: "Acesso, correção, revogação de consentimento e informação sobre uso.",
          process: "Use a página de privacidade ou fale com a casa pelo canal oficial.",
          policy: "Ler política de privacidade",
          details: "Mais detalhes",
          download: "Exportar meus dados",
          requestTitle: "Pedido do titular",
          requestLead:
            "Se quiser revisar, corrigir ou pedir revogação, envie um pedido curto por aqui. O registro vai para a equipe responsável.",
          requestType: "Tipo do pedido",
          requestTypes: {
            acesso: "Acesso aos dados",
            correcao: "Correção de dados",
            revogacao: "Revogação de consentimento",
            eliminacao: "Eliminação quando cabível",
          },
          detailsLabel: "Detalhe opcional",
          detailsPlaceholder: "Se quiser, explique de forma breve o pedido.",
          send: "Enviar pedido",
          recent: "Pedidos recentes",
          lib: "Biblioteca",
          overdue: "Empréstimos vencidos",
          activeLoans: "Empréstimos ativos",
          dueIn: "Devolve em",
          returnsIn: "Vence em",
          queue: "Posição na fila",
          noActive: "Nenhum empréstimo ou reserva ativo",
          movements: "Livraria",
          schedules: "Escalas",
          volunteering: "Voluntariado",
          consents: "Consentimentos LGPD",
          consented: "Consentido em",
          noPersonalData: "Nenhum dado pessoal disponível",
          roleAdmin: "Administrador",
          rolePublic: "Usuário público",
        };

  const summaryCards = [
    { label: copy.summary[0][0], value: emprestimosAtivos.length, note: copy.summary[0][1] },
    { label: copy.summary[1][0], value: reservasTyped.length, note: copy.summary[1][1] },
    { label: copy.summary[2][0], value: movimentosTyped.length, note: copy.summary[2][1] },
    { label: copy.summary[3][0], value: escalasTyped.length, note: copy.summary[3][1] },
    { label: copy.summary[4][0], value: voluntariadosTyped.length, note: copy.summary[4][1] },
    { label: copy.summary[5][0], value: consentimentosTyped.length, note: copy.summary[5][1] },
  ];

  const menuItems = [
    { href: "#resumo", label: locale === "en" ? "Overview" : "Resumo", note: copy.title },
    pessoa ? { href: "#dados-pessoais", label: copy.personalData, note: locale === "en" ? "Personal data" : "Cadastro" } : null,
    { href: "#privacidade", label: copy.privacy, note: locale === "en" ? "LGPD" : "Direitos" },
    { href: "#pedido-titular", label: copy.requestTitle, note: locale === "en" ? "Privacy request" : "Solicitações" },
    pedidosTitularTyped.length > 0 ? { href: "#pedidos-recentes", label: copy.recent, note: `${pedidosTitularTyped.length} ${locale === "en" ? "items" : "registros"}` } : null,
    usuario?.pode_biblioteca ? { href: "#biblioteca", label: copy.lib, note: locale === "en" ? "Library access" : "Acervo" } : null,
    usuario?.pode_livraria && movimentosTyped.length > 0 ? { href: "#livraria", label: copy.movements, note: `${movimentosTyped.length} ${locale === "en" ? "records" : "registros"}` } : null,
    usuario?.pode_escalas && escalasTyped.length > 0 ? { href: "#escalas", label: copy.schedules, note: `${escalasTyped.length} ${locale === "en" ? "items" : "compromissos"}` } : null,
    voluntariadosTyped.length > 0 ? { href: "#voluntariado", label: copy.volunteering, note: `${voluntariadosTyped.length} ${locale === "en" ? "items" : "serviços"}` } : null,
    consentimentosTyped.length > 0 ? { href: "#consentimentos", label: copy.consents, note: `${consentimentosTyped.length} ${locale === "en" ? "items" : "consentimentos"}` } : null,
  ].filter(Boolean) as { href: string; label: string; note: string }[];

  return (
    <main className="area-page">
      <EnsureUserSystem />
      <section className="area-hero" id="resumo">
        <div className="area-hero-top">
          <div>
            <p className="eyebrow">{copy.eyebrow}</p>
            <h1 className="area-hero-title">{copy.title}</h1>
            <p className="area-subtitle">{copy.subtitle}</p>
          </div>
        </div>

        <div className="area-summary-grid">
          {summaryCards.map((item) => (
            <div key={item.label} className="area-summary-card">
              <strong>{item.value}</strong>
              <span>
                {item.label}
                <br />
                {item.note}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="area-body">
        <aside className="area-menu" aria-label={locale === "en" ? "Area menu" : "Menu da área"}>
          <div className="area-menu-card">
            <span className="area-menu-kicker">{locale === "en" ? "Quick menu" : "Menu rápido"}</span>
            <h2>{locale === "en" ? "Sections" : "Seções"}</h2>
            <nav className="area-menu-nav">
              {menuItems.map((item) => (
                <Link key={item.href} href={item.href} className="area-menu-link">
                  <span>{item.label}</span>
                  <small>{item.note}</small>
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <div className="area-content">
          {pessoa && (
            <section className="area-section" id="dados-pessoais">
              <h2 className="area-section-title">{copy.personalData}</h2>
              <div className="admin-card">
                <div className="stat-grid stat-grid-220">
                  <div className="area-panel-item">
                    <strong>{locale === "en" ? "Name" : "Nome"}</strong>
                    <p>{pessoa.nome}</p>
                  </div>
                  <div className="area-panel-item">
                    <strong>Email</strong>
                    <p>{user.email}</p>
                  </div>
                  <div className="area-panel-item">
                    <strong>CPF</strong>
                    <p>{pessoa.cpf || (locale === "en" ? "Not informed" : "Não informado")}</p>
                  </div>
                  <div className="area-panel-item">
                    <strong>{locale === "en" ? "Phone" : "Telefone"}</strong>
                    <p>{pessoa.telefone || (locale === "en" ? "Not informed" : "Não informado")}</p>
                  </div>
                  <div className="area-panel-item">
                    <strong>{locale === "en" ? "Status" : "Status"}</strong>
                    <p>{pessoa.status}</p>
                  </div>
                  <div className="area-panel-item">
                    <strong>{locale === "en" ? "Profile" : "Perfil"}</strong>
                    <p>{usuario?.perfil || siteRole || (locale === "en" ? "Public" : "Público")}</p>
                  </div>
                  <div className="area-panel-item">
                    <strong>{locale === "en" ? "Role" : "Regra"}</strong>
                    <p>{hasAdminAccess ? copy.roleAdmin : copy.rolePublic}</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="area-section" id="privacidade">
            <h2 className="area-section-title">{copy.privacy}</h2>
            <div className="admin-card">
              <div className="area-panel-grid area-panel-grid-220">
                <div className="area-panel-item">
                  <strong>{locale === "en" ? "What you can request" : "O que você pode pedir"}</strong>
                  <p>{copy.rights}</p>
                </div>
                <div className="area-panel-item">
                  <strong>{locale === "en" ? "How to proceed" : "Como tratar"}</strong>
                  <p>{copy.process}</p>
                </div>
                <div className="area-panel-item">
                  <strong>{locale === "en" ? "Where to read" : "Onde ver"}</strong>
                  <p>
                    <Link href="/privacidade">{copy.policy}</Link> · <Link href="/lgpd">{copy.details}</Link>
                  </p>
                </div>
                <div className="area-panel-item">
                  <strong>{locale === "en" ? "Download data" : "Baixar dados"}</strong>
                  <p>
                    <Link href="/api/lgpd/export">{copy.download}</Link>
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="area-section" id="pedido-titular">
            <h2 className="area-section-title">{copy.requestTitle}</h2>
            <div className="admin-card">
              <p className="area-section-lead">
                {copy.requestLead}
              </p>
              <LgpdRequestModal
                title={copy.requestTitle}
                lead={copy.requestLead}
                requestTypeLabel={copy.requestType}
                detailsLabel={copy.detailsLabel}
                detailsPlaceholder={copy.detailsPlaceholder}
                sendLabel={copy.send}
                openLabel={locale === "en" ? "Open request menu" : "Abrir pedido"}
                closeLabel={locale === "en" ? "Close" : "Fechar"}
                action={submitTitularRequest}
                requestTypes={[
                  { value: "acesso", label: copy.requestTypes.acesso },
                  { value: "correcao", label: copy.requestTypes.correcao },
                  { value: "revogacao", label: copy.requestTypes.revogacao },
                  { value: "eliminacao", label: copy.requestTypes.eliminacao },
                ]}
              />
            </div>
          </section>

          {pedidosTitular.length > 0 && (
            <section className="area-section" id="pedidos-recentes">
              <h2 className="area-section-title">{copy.recent}</h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {pedidosTitularTyped.map((pedido) => (
                    <div key={pedido.id} className="area-panel-item">
                      <strong>
                        {pedido.request_type === "acesso"
                          ? copy.requestTypes.acesso
                          : pedido.request_type === "correcao"
                            ? copy.requestTypes.correcao
                            : pedido.request_type === "revogacao"
                              ? copy.requestTypes.revogacao
                              : copy.requestTypes.eliminacao}
                      </strong>
                      <p className="mb-1">
                        {pedido.status}
                        {pedido.resolvido_em
                          ? ` · ${locale === "en" ? "completed on" : "concluído em"} ${new Date(pedido.resolvido_em).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR")}`
                          : ""}
                      </p>
                      <p className="text-sm-muted">
                        {new Date(pedido.created_at ?? new Date().toISOString()).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {usuario?.pode_biblioteca && (
            <section className="area-section" id="biblioteca">
              <h2 className="area-section-title">{copy.lib}</h2>
              <div className="admin-card">
                {emprestimosVencidos.length > 0 && (
                  <div className="area-panel-item area-panel-error mb-1">
                    <strong className="inline-status inline-status-danger">
                      {locale === "en"
                        ? `Overdue loans (${emprestimosVencidos.length})`
                        : `Empréstimos vencidos (${emprestimosVencidos.length})`}
                    </strong>
                    <div className="area-panel-grid area-panel-grid--mt">
                      {emprestimosVencidos.map((e) => (
                        <div key={e.id} className="area-panel-item">
                          <strong>{e.exemplares?.obra?.titulo}</strong>
                          <p>{copy.returnsIn} {e.prazo_devolucao}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {emprestimosAtivos.length > 0 && (
                  <div className="area-panel-grid area-panel-grid--mb">
                    <strong className="area-section-title area-section-title--sm">
                      {locale === "en"
                        ? `Active loans (${emprestimosAtivos.length})`
                        : `Empréstimos ativos (${emprestimosAtivos.length})`}
                    </strong>
                    {emprestimosAtivos.map((e) => (
                      <div key={e.id} className="area-panel-item">
                        <strong>{e.exemplares?.obra?.titulo}</strong>
                        <p>{copy.dueIn} {e.prazo_devolucao}</p>
                      </div>
                    ))}
                  </div>
                )}

                {reservas.length > 0 && (
                  <div className="area-panel-grid">
                    <strong className="area-section-title area-section-title--sm">
                      {locale === "en" ? `Reservations (${reservas.length})` : `Reservas (${reservas.length})`}
                    </strong>
                    {reservasTyped.map((r) => (
                      <div key={r.id} className="area-panel-item">
                        <strong>{r.obras?.titulo}</strong>
                        <p>{copy.queue}: {r.posicao_fila}</p>
                      </div>
                    ))}
                  </div>
                )}

                {emprestimos.length === 0 && reservas.length === 0 && (
                  <div className="area-empty">{copy.noActive}</div>
                )}
              </div>
            </section>
          )}

          {usuario?.pode_livraria && movimentosLivraria.length > 0 && (
            <section className="area-section" id="livraria">
              <h2 className="area-section-title">{copy.movements}</h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {movimentosTyped.map((m) => (
                    <div key={m.id} className="area-panel-item">
                      <strong>{m.produtos_livraria?.titulo}</strong>
                      <p>
                        {m.tipo} · {new Date(m.criado_em ?? new Date().toISOString()).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {usuario?.pode_escalas && escalas.length > 0 && (
            <section className="area-section" id="escalas">
              <h2 className="area-section-title">{copy.schedules}</h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {escalasTyped.map((e) => (
                    <div key={e.id} className="area-panel-item">
                      <strong>{e.funcoes?.nome}</strong>
                      <p>{e.reunioes?.data}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {minhasTarefas.length > 0 && (
            <section className="area-section" id="tarefas">
              <h2 className="area-section-title">
                {locale === "en" ? "Assigned Tasks" : "Minhas tarefas atribuídas"}
              </h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {minhasTarefas.map((tarefa) => {
                    const dept = Array.isArray(tarefa.departamentos) ? tarefa.departamentos[0] : tarefa.departamentos;
                    return (
                      <div key={tarefa.id} className="area-panel-item">
                        <strong>{tarefa.titulo}</strong>
                        <p>
                          Status: {tarefa.status} · Prioridade: {tarefa.prioridade}
                          {dept?.nome ? ` · ${dept.nome}` : ""}
                          {tarefa.prazo ? ` · Prazo: ${new Date(`${tarefa.prazo}T00:00:00`).toLocaleDateString("pt-BR")}` : ""}
                        </p>
                        {tarefa.descricao && <p>{tarefa.descricao}</p>}
                        {tarefa.status !== "concluida" && tarefa.status !== "cancelada" && (
                          <div className="module-grid align-start">
                            {tarefa.status === "pendente" && (
                              <form action={atualizarMinhaTarefaStatus}>
                                <input type="hidden" name="tarefa_id" value={tarefa.id} />
                                <input type="hidden" name="status" value="em_andamento" />
                                <button type="submit" className="admin-btn admin-btn-small admin-btn-secondary">
                                  Iniciar
                                </button>
                              </form>
                            )}
                            <form action={atualizarMinhaTarefaStatus}>
                              <input type="hidden" name="tarefa_id" value={tarefa.id} />
                              <input type="hidden" name="status" value="concluida" />
                              <button type="submit" className="admin-btn admin-btn-small admin-btn-primary">
                                Concluir
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {voluntariados.length > 0 && (
            <section className="area-section" id="voluntariado">
              <h2 className="area-section-title">{copy.volunteering}</h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {voluntariadosTyped.map((v) => (
                    <div key={v.id} className="area-panel-item">
                      <strong>{v.servico}</strong>
                      <p>{v.horarios}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {modelosTermos.length > 0 && (
            <section className="area-section" id="termos">
              <h2 className="area-section-title">
                {locale === "en" ? "Terms & Authorizations" : "Termos e Autorizações (Assinatura Digital)"}
              </h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {modelosTermos.map((modelo) => {
                    const assinatura = meusTermosAssinados.find((t) => t.modelo_id === modelo.id);
                    const finalidade =
                      modelo.tipo === "autorizacao_imagem"
                        ? "uso_imagem_voz_adulto"
                        : modelo.tipo === "autorizacao_imagem_menor"
                          ? "uso_imagem_voz_menor"
                          : modelo.tipo === "termo_voluntariado"
                            ? "servico_voluntario"
                            : "";
                    return (
                      <div key={modelo.id} className="area-panel-item">
                        <strong>
                          {modelo.titulo} {modelo.versao ? `(v${modelo.versao})` : ""}
                        </strong>
                        {modelo.conteudo && <p>{modelo.conteudo}</p>}
                        {assinatura ? (
                          <p>
                            ✅ Assinado em{" "}
                            {assinatura.data_assinatura
                              ? new Date(`${assinatura.data_assinatura}T00:00:00`).toLocaleDateString("pt-BR")
                              : "—"}
                            {assinatura.validade
                              ? ` · Válido até ${new Date(`${assinatura.validade}T00:00:00`).toLocaleDateString("pt-BR")}`
                              : ""}
                          </p>
                        ) : (
                          <form action={assinarTermoDigital} className="module-grid align-start">
                            <input type="hidden" name="modelo_id" value={modelo.id} />
                            <input type="hidden" name="finalidade" value={finalidade} />
                            <label className="lgpd-consent-check">
                              <input type="checkbox" name="ciencia" required />
                              <span>Li e concordo com este termo.</span>
                            </label>
                            <button type="submit" className="admin-btn admin-btn-small admin-btn-primary">
                              Assinar digitalmente
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {Boolean(pessoa?.id) && usuario?.perfil !== "tarefeiro" && (
            <section className="area-section" id="quer-ser-tarefeiro">
              <h2 className="area-section-title">
                {locale === "en" ? "Want to become a volunteer worker?" : "Quer ser Tarefeiro?"}
              </h2>
              <div className="admin-card">
                <p>
                  Consulte o <Link href="/estatuto-e-regras">Estatuto e Regras de Participação</Link>. A análise segue critérios objetivos (
                  {regrasTarefeiro?.meses_minimos_frequentador ?? 0} mês(es) de frequentador,{' '}
                  {regrasTarefeiro?.estudos_minimos_periodo ?? 0} presença(s) nos estudos de{' '}
                  {regrasTarefeiro?.dia_estudo_referencia ?? "Terça-feira"} nos últimos{' '}
                  {regrasTarefeiro?.periodo_estudos_meses ?? 6} mês(es), e prazo de{' '}
                  {regrasTarefeiro?.prazo_sindicancia_dias ?? 60} dias para sindicância e reunião da Diretoria).
                </p>

                {minhaCandidatura && ["enviada", "em_sindicancia", "em_reuniao_diretoria"].includes(minhaCandidatura.status) ? (
                  <div className="area-panel-item">
                    <strong>Candidatura em análise — Status: {minhaCandidatura.status}</strong>
                    <p>
                      Prazo previsto: {minhaCandidatura.prazo_analise_em ? new Date(minhaCandidatura.prazo_analise_em).toLocaleDateString("pt-BR") : "—"} ·
                      Tempo apurado: {minhaCandidatura.meses_frequentador_apurado ?? 0} mês(es) ·
                      Presenças em estudo: {minhaCandidatura.presencas_estudo_apuradas ?? 0}
                    </p>
                    {candidaturaEventos.length > 0 && (
                      <ul>
                        {candidaturaEventos.map((ev) => (
                          <li key={ev.id}>
                            {new Date(ev.criado_em).toLocaleDateString("pt-BR")} — <strong>{ev.status_novo}</strong>
                            {ev.motivo ? `: ${ev.motivo}` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <>
                    {minhaCandidatura?.status === "negada" && (
                      <div className="area-panel-item" role="status">
                        <strong>Bilhete de Devolutiva — Candidatura não aprovada neste ciclo</strong>
                        <p><strong>Motivo:</strong> {minhaCandidatura.decisao_motivo || "Não informado."}</p>
                        {minhaCandidatura.decisao_regras_referencia && (
                          <p><strong>Regras de referência:</strong> {minhaCandidatura.decisao_regras_referencia}</p>
                        )}
                      </div>
                    )}

                    <form action={salvarOuEnviarCandidaturaTarefeiro} className="login-form">
                      <div className="form-group">
                        <label htmlFor="motivacao">Por que você deseja servir como tarefeiro?</label>
                        <textarea
                          id="motivacao"
                          name="motivacao"
                          rows={2}
                          defaultValue={minhaCandidatura?.status === "rascunho" ? (minhaCandidatura.respostas_guiadas?.motivacao ?? "") : ""}
                          className="profile-form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="disponibilidade">Quais dias e horários você tem disponibilidade?</label>
                        <input
                          id="disponibilidade"
                          name="disponibilidade"
                          type="text"
                          placeholder="Ex.: Terças 19h30 e Quintas 18h30–20h30"
                          defaultValue={minhaCandidatura?.status === "rascunho" ? (minhaCandidatura.respostas_guiadas?.disponibilidade ?? "") : ""}
                          className="profile-form-input"
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="participa_estudo_terca">Você participa dos estudos de {regrasTarefeiro?.dia_estudo_referencia ?? "Terça-feira"}?</label>
                        <select
                          id="participa_estudo_terca"
                          name="participa_estudo_terca"
                          defaultValue={minhaCandidatura?.status === "rascunho" ? (minhaCandidatura.respostas_guiadas?.participa_estudo_terca ?? "nao") : "nao"}
                          className="profile-form-input"
                        >
                          <option value="sim">Sim, regularmente</option>
                          <option value="ocasionalmente">Ocasionalmente</option>
                          <option value="nao">Ainda não</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label htmlFor="departamento_id">Departamento de interesse (opcional)</label>
                        <select
                          id="departamento_id"
                          name="departamento_id"
                          defaultValue={minhaCandidatura?.status === "rascunho" ? (minhaCandidatura.departamento_id ?? "") : ""}
                          className="profile-form-input"
                        >
                          <option value="">Decidir junto com a Diretoria</option>
                          {deptsJornada.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.nome}{d.codigo_feb ? ` (${d.codigo_feb})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Funções de interesse (opcional)</label>
                        <div className="lgpd-consent-stack" style={{ maxHeight: "10rem", overflowY: "auto" }}>
                          {funcoesJornada.map((f) => (
                            <label key={f.id} className="lgpd-consent-check">
                              <input
                                type="checkbox"
                                name="funcao_ids"
                                value={f.id}
                                defaultChecked={minhaCandidatura?.status === "rascunho" && Boolean(minhaCandidatura.funcao_ids?.includes(f.id))}
                              />
                              <span>
                                {f.nome}
                                {f.rotina_especial ? " (rotina especial)" : ""}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                      <label className="lgpd-consent-check">
                        <input
                          type="checkbox"
                          name="usa_rotina_especial"
                          defaultChecked={minhaCandidatura?.status === "rascunho" && Boolean(minhaCandidatura.usa_rotina_especial)}
                        />
                        <span>Solicito análise pela rotina especial (ex.: Músico / Apoio Musical).</span>
                      </label>
                      <div className="module-grid align-start">
                        <button type="submit" name="acao" value="rascunho" className="admin-btn admin-btn-secondary">
                          Salvar rascunho
                        </button>
                        <button type="submit" name="acao" value="enviar" className="admin-btn admin-btn-primary">
                          Enviar para Diretoria ({regrasTarefeiro?.prazo_sindicancia_dias ?? 60} dias)
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            </section>
          )}

          {consentimentos.length > 0 && (
            <section className="area-section" id="consentimentos">
              <h2 className="area-section-title">{copy.consents}</h2>
              <div className="admin-card">
                <div className="area-panel-grid">
                  {consentimentosTyped.map((c) => (
                    <div key={c.id} className="area-panel-item">
                      <strong>{c.finalidade}</strong>
                      <p>
                        {copy.consented} {new Date(c.data_consentimento ?? new Date().toISOString()).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

    </main>
  );
}

export default MinhaAreaContent;
