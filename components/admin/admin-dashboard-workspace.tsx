"use client";

import { useAdminShellArea } from "@/components/admin/use-admin-shell-area";
import type { AdminDashboardSummary } from "@/lib/admin/dashboard";
import { createAdminDashboardViewModel } from "@/lib/admin/dashboard-view-model";
import { AdminMetricCard, AdminPanel } from "@/components/admin/ui";
import { CarrosselIndicadores } from "@/components/carrossel-indicadores";

type AdminDashboardWorkspaceProps = {
  summary: AdminDashboardSummary;
};

function SectionCard({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions: Array<{ href: string; label: string }>;
}) {
  return (
    <AdminPanel eyebrow={title} description={description}>

      {actions.length > 0 && (
        <div className="admin-dashboard-actions">
          {actions.map((action) => (
            <a key={action.href} href={action.href} className="admin-btn admin-btn-secondary">
              {action.label}
            </a>
          ))}
        </div>
      )}
    </AdminPanel>
  );
}

export function AdminDashboardWorkspace({ summary }: AdminDashboardWorkspaceProps) {
  const { area } = useAdminShellArea();
  const { summaryCards, monthLabel, nextMeetingLabel, scale } = createAdminDashboardViewModel(summary);

  if (area === "perfil") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Perfil</span>
            <h1 className="admin-page-title">Conta e acesso</h1>
            <p className="admin-page-subtitle">
              Ajustes pessoais, sessão ativa e atalho para a área interna.
            </p>
          </div>

        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Sessão"
            description="Use esta visão para revisar seus dados públicos e sair quando terminar."
            actions={[]}
          />
          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Atalhos</span>
            <div className="admin-card-grid admin-metric-grid admin-metric-grid--compacta">
              <AdminMetricCard value="2" label="Rotas principais" />
              <AdminMetricCard value="1" label="Sessão ativa" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (area === "geef") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Geef</span>
            <h1 className="admin-page-title">Gestão da instituição</h1>
            <p className="admin-page-subtitle">
              Identificação, estrutura, identidade visual, documentos e cadastros-base da casa.
            </p>
          </div>

        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Estrutura institucional"
            description="Abra os cadastros que mantêm a base organizacional da casa."
            actions={[]}
          />

          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Visão rápida</span>
            <CarrosselIndicadores indicadores={summaryCards} rotulo="Indicadores" />
          </div>
        </div>
      </div>
    );
  }

  if (area === "reuniao-publica") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Reunião pública</span>
            <h1 className="admin-page-title">Reunião pública</h1>
            <p className="admin-page-subtitle">
              Conduza a reunião e controle a exibição pública das músicas em um único espaço.
            </p>
          </div>

        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Controle ao vivo"
            description="Use este espaço para acessar o catálogo, ajustar a tela pública e alterar a música exibida."
            actions={[]}
          />

          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Operação rápida</span>
            <div className="admin-card-grid admin-metric-grid admin-metric-grid--compacta">
              <div className="admin-card admin-stat-card">
                <p className="admin-stat-value">16:9</p>
                <p className="admin-stat-label">Formato de tela</p>
              </div>
              <div className="admin-card admin-stat-card">
                <p className="admin-stat-value">1</p>
                <p className="admin-stat-label">Tela vinculada por vez</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (area === "pessoas") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Tarefeiros</span>
            <h1 className="admin-page-title">Cadastro e vínculo</h1>
            <p className="admin-page-subtitle">Tudo que depende de cadastro de tarefeiro, usuário e estrutura interna.</p>
          </div>
        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Cadastro central"
            description="Abra a base de tarefeiros, vínculos e departamentos."
            actions={[]}
          />
          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Resumo</span>
            <CarrosselIndicadores indicadores={summaryCards} rotulo="Indicadores" />
          </div>
        </div>
      </div>
    );
  }

  if (area === "governanca") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Governança</span>
            <h1 className="admin-page-title">Gestão e direção</h1>
            <p className="admin-page-subtitle">Diretorias, cargos, assembleias e documentos institucionais.</p>
          </div>
        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Estrutura institucional"
            description="Abra as áreas que formam a governança."
            actions={[]}
          />
          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Leitura rápida</span>
            <p className="admin-page-subtitle">Use a barra superior para trocar de área e a lateral para entrar nas telas de detalhe.</p>
          </div>
        </div>
      </div>
    );
  }

  if (area === "documentos") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Documentos</span>
            <h1 className="admin-page-title">LGPD e registros</h1>
            <p className="admin-page-subtitle">Modelos, pedidos do titular, consentimentos e leitura online da governança.</p>
          </div>
        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="LGPD"
            description="Abra a estrutura de documentos e auditoria."
            actions={[]}
          />
          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Documentos vivos</span>
            <p className="admin-page-subtitle">
              A leitura institucional já nasce como conteúdo online, com exportação e impressão como ações secundárias.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (area === "sistema") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Sistema</span>
            <h1 className="admin-page-title">Saúde e suporte</h1>
            <p className="admin-page-subtitle">Observabilidade, migrações, idiomas e usuários problemáticos.</p>
          </div>
        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Suporte operacional"
            description="Use o menu contextual acima para acessar manutenção, diagnósticos e configurações do sistema."
            actions={[]}
          />
          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Status</span>
            <p className="admin-page-subtitle">Quando essa aba estiver ativa, a lateral deve mostrar só o suporte e as ferramentas do sistema.</p>
          </div>
        </div>
      </div>
    );
  }

  if (area === "operacao") {
    return (
      <div className="admin-dashboard-page">
        <section className="admin-page-header admin-card admin-page-header--hero">
          <div className="admin-page-header-copy">
            <span className="admin-dashboard-kicker">Operação</span>
            <h1 className="admin-page-title">Rotinas do dia a dia</h1>
            <p className="admin-page-subtitle">Escalas, biblioteca, livraria, atendimento e comunicação.</p>
          </div>
        </section>

        <div className="admin-dashboard-hero">
          <SectionCard
            title="Atalhos operacionais"
            description="Abra o que precisa sem poluir a tela com blocos repetidos."
            actions={[]}
          />
          <div className="admin-card admin-dashboard-panel admin-subtle-card">
            <span className="admin-inline-pill">Resumo</span>
            <dl className="admin-dashboard-info">
              <div><dt>Mês atual</dt><dd>{monthLabel}</dd></div>
              <div><dt>Próxima reunião</dt><dd>{nextMeetingLabel}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard-page admin-dashboard-page--panel">
      <section className="admin-page-header admin-card admin-page-header--hero">
        <div className="admin-page-header-copy">
          <h1 className="admin-page-title">Dashboard</h1>
        </div>
      </section>

      {/* Estatísticas em carrossel 1 por vez (mesma base da Minha
          Área): destaque com número/pendência, zeros recolhidos.
          Antes eram cartões enormes empilhados (print 27/12/2026). */}
      <CarrosselIndicadores
        indicadores={summaryCards}
        rotulo="Indicadores do painel"
        textoCalmo="Nada pendente por aqui."
      />

      <section className="admin-card admin-dashboard-info-card" aria-label="Resumo do mês">
        <dl className="admin-dashboard-info">
          <div><dt>Mês atual</dt><dd>{monthLabel}</dd></div>
          <div><dt>Próxima reunião</dt><dd>{nextMeetingLabel}</dd></div>
          <div><dt>Escala do mês</dt><dd>{scale.title}</dd></div>
        </dl>
        <p className="admin-dashboard-info-nota">{scale.description}</p>
      </section>
    </div>
  );
}
