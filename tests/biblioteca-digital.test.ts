import { describe, expect, it } from 'vitest';
import { BIBLIOTECA_DIGITAL_MAX_FILE_SIZE, validateBibliotecaDigitalPdf } from '@/lib/biblioteca/digital';

describe('acervo digital da Biblioteca', () => {
  const valid = { name: 'artigo.pdf', type: 'application/pdf', size: 128, header: new TextEncoder().encode('%PDF-1.7') };

  it('aceita PDF dentro do limite com assinatura reconhecida', () => {
    expect(validateBibliotecaDigitalPdf(valid)).toBeNull();
  });

  it('rejeita arquivo maior que 50 MB e conteúdo com MIME forjado', () => {
    expect(validateBibliotecaDigitalPdf({ ...valid, size: BIBLIOTECA_DIGITAL_MAX_FILE_SIZE + 1 })).toContain('50 MB');
    expect(validateBibliotecaDigitalPdf({ ...valid, header: new TextEncoder().encode('not a pdf') })).toContain('assinatura');
    expect(validateBibliotecaDigitalPdf({ ...valid, name: 'arquivo.pdf', type: 'text/plain' })).toContain('somente arquivos PDF');
  });
});
