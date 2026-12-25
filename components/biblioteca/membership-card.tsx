import { code39Bars } from '@/lib/biblioteca/code39';

export type MembershipCardData = {
  nome: string;
  tipo_associacao_nome: string | null;
  inicio_em: string;
  fim_em: string | null;
  status: string;
  codigo_cartao: string;
  circulacao_bloqueada: boolean;
};

function Barcode({ value }: { value: string }) {
  const { bars, width } = code39Bars(value);
  return (
    <svg className="library-label-barcode library-membership-barcode" viewBox={`0 0 ${width} 48`} role="img" aria-label={`Código de barras ${value}`}>
      {bars.map((bar, index) => <rect key={`${bar.x}-${index}`} x={bar.x} y="0" width={bar.width} height="48" fill="#000" />)}
    </svg>
  );
}

export function MembershipCard({ association, vigencyLabel, isCurrent }: {
  association: MembershipCardData;
  vigencyLabel: string;
  isCurrent: boolean;
}) {
  return (
    <article className="library-membership-card">
      <header><span>GEEF · Biblioteca</span><strong>CARTEIRINHA DE ASSOCIADO</strong></header>
      <h2>{association.nome}</h2>
      <p>{association.tipo_associacao_nome || 'Associado da Biblioteca'}</p>
      <p>Vigência: {new Date(`${association.inicio_em}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })} a {association.fim_em ? new Date(`${association.fim_em}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'indeterminada'}</p>
      <strong className={isCurrent && !association.circulacao_bloqueada ? 'library-card-status-active' : 'library-card-status-inactive'}>
        {association.circulacao_bloqueada ? 'Circulação bloqueada' : vigencyLabel}
      </strong>
      <Barcode value={association.codigo_cartao} />
      <span className="library-label-code">{association.codigo_cartao}</span>
    </article>
  );
}
