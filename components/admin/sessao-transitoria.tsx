import Link from "next/link";

/**
 * Tela de falha transitória de sessão (Jean, 27/12/2026):
 * quem já está logado nunca é mandado ao login por demora ou
 * falha de rede ao confirmar a sessão. Tentar de novo é a ação
 * principal; entrar novamente fica como saída secundária para
 * o caso raro de a sessão ter expirado de verdade com cookie
 * presente. Usada pelo layout do admin e pelo AdminModuleGate,
 * para a mensagem ser uma só.
 */
export function SessaoTransitoria({ href }: { href: string }) {
  return (
    <div className="admin-access-denied">
      <div className="admin-access-denied-content">
        <h1>Não foi possível confirmar sua sessão</h1>
        <p className="text-center-muted">
          Você continua logado. A confirmação com o servidor demorou ou
          falhou agora; tente de novo em instantes.
        </p>
        <Link href={href} className="text-primary">
          Tentar de novo
        </Link>
        <p className="text-center-muted">
          <Link href={`/login?next=${encodeURIComponent(href)}`}>
            Entrar novamente
          </Link>
        </p>
      </div>
    </div>
  );
}
