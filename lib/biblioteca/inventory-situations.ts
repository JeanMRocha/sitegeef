export const inventorySituations = ['disponivel', 'emprestado', 'reservado', 'danificado', 'perdido'] as const;
export type BibliotecaInventorySituation = typeof inventorySituations[number];
export const inventorySituationLabels: Record<BibliotecaInventorySituation, string> = {
  disponivel: 'Disponível', emprestado: 'Emprestado', reservado: 'Reservado', danificado: 'Danificado', perdido: 'Perdido',
};
