export const BIBLIOTECA_DIGITAL_MAX_FILE_SIZE = 50 * 1024 * 1024;

export function validateBibliotecaDigitalPdf(input: { name: string; type: string; size: number; header: Uint8Array }) {
  if (!input.size || input.size > BIBLIOTECA_DIGITAL_MAX_FILE_SIZE) return 'Selecione um PDF com até 50 MB.';
  if (input.type !== 'application/pdf' || !input.name.toLowerCase().endsWith('.pdf')) return 'O acervo digital aceita somente arquivos PDF.';
  if (new TextDecoder().decode(input.header.slice(0, 5)) !== '%PDF-') return 'O conteúdo enviado não tem assinatura de PDF válida.';
  return null;
}
