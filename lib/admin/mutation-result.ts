/** Reject explicit failure results while allowing legacy actions returning void. */
export function assertMutationSucceeded(result: unknown): void {
  if (result === null || result === false || (
    typeof result === 'object' && result !== null && 'success' in result && result.success === false
  )) {
    throw new Error('Não foi possível concluir a operação.');
  }
}
