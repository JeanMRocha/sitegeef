export type LibraryAssociationVigency = 'vigente' | 'a_iniciar' | 'vencida' | 'suspensa' | 'encerrada';
export type LibraryAssociationRecord = { status: string; inicio_em: string; fim_em: string | null };

export function getLibraryAssociationVigency(
  association: LibraryAssociationRecord,
  today = new Date().toISOString().slice(0, 10),
): LibraryAssociationVigency {
  if (association.status === 'suspenso') return 'suspensa';
  if (association.status !== 'ativo') return 'encerrada';
  if (association.inicio_em > today) return 'a_iniciar';
  if (association.fim_em && association.fim_em < today) return 'vencida';
  return 'vigente';
}

export function canRenewLibraryAssociation(
  association: LibraryAssociationRecord,
  today = new Date().toISOString().slice(0, 10),
): boolean {
  if (association.inicio_em >= today) return false;
  if (association.status === 'ativo') return !association.fim_em || association.fim_em < today;
  return association.status === 'encerrado' && association.fim_em !== null && association.fim_em < today;
}

export const libraryAssociationVigencyLabels: Record<LibraryAssociationVigency, string> = {
  vigente: 'Vigente', a_iniciar: 'A iniciar', vencida: 'Vencida', suspensa: 'Suspensa', encerrada: 'Encerrada',
};
