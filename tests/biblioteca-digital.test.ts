import { describe, expect, it } from 'vitest';
import { BIBLIOTECA_DIGITAL_MAX_FILE_SIZE, resolveBibliotecaDigitalFormat, validateBibliotecaDigitalFile } from '@/lib/biblioteca/digital';

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (value: string) => new TextEncoder().encode(value);

describe('acervo digital da Biblioteca', () => {
  const valid = { name: 'artigo.pdf', type: 'application/pdf', size: 128, header: text('%PDF-1.7') };

  it('aceita PDF dentro do limite com assinatura reconhecida', () => {
    expect(validateBibliotecaDigitalFile(valid)).toBeNull();
  });

  it('aceita os formatos documentais e de mídia definidos para o catálogo', () => {
    const files = [
      ['nota.rtf', 'application/rtf', text('{\\rtf1')],
      ['nota.txt', 'text/plain', text('conteúdo de texto')],
      ['texto.odt', 'application/vnd.oasis.opendocument.text', bytes(0x50, 0x4b, 0x03, 0x04)],
      ['planilha.ods', 'application/vnd.oasis.opendocument.spreadsheet', bytes(0x50, 0x4b, 0x03, 0x04)],
      ['apresentacao.odp', 'application/vnd.oasis.opendocument.presentation', bytes(0x50, 0x4b, 0x03, 0x04)],
      ['legado.doc', 'application/msword', bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)],
      ['legado.xls', 'application/vnd.ms-excel', bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)],
      ['legado.ppt', 'application/vnd.ms-powerpoint', bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)],
      ['dados.csv', 'text/csv', text('a,b\n1,2')],
      ['foto.jpg', 'image/jpeg', bytes(0xff, 0xd8, 0xff)],
      ['foto.png', 'image/png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
      ['foto.gif', 'image/gif', text('GIF89a')],
      ['som.ogg', 'audio/ogg', text('OggS')],
      ['som.mp3', 'audio/mpeg', text('ID3')],
      ['filme.avi', 'video/x-msvideo', text('RIFF0000AVI ')],
      ['filme.mpeg', 'video/mpeg', bytes(0, 0, 1, 0xb3)],
      ['filme.mp4', 'video/mp4', text('0000ftyp')],
      ['filme.mkv', 'video/x-matroska', bytes(0x1a, 0x45, 0xdf, 0xa3)],
      ['filme.wmv', 'video/x-ms-wmv', bytes(0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0xa6, 0xd9, 0, 0xaa, 0, 0x62, 0xce, 0x6c)],
      ['som.wma', 'audio/x-ms-wma', bytes(0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0xa6, 0xd9, 0, 0xaa, 0, 0x62, 0xce, 0x6c)],
    ] as const;
    for (const [name, type, header] of files) {
      expect(validateBibliotecaDigitalFile({ name, type, header, size: header.length }), name).toBeNull();
    }
  });

  it('rejeita formatos e tipos MIME não permitidos', () => {
    expect(resolveBibliotecaDigitalFormat('arquivo.exe', 'application/octet-stream')).toBeNull();
    expect(validateBibliotecaDigitalFile({ ...valid, name: 'arquivo.pdf', type: 'text/plain' })).toContain('Formato não aceito');
  });

  it('rejeita arquivos grandes, assinatura forjada e texto inválido', () => {
    expect(validateBibliotecaDigitalFile({ ...valid, size: BIBLIOTECA_DIGITAL_MAX_FILE_SIZE + 1 })).toContain('50 MB');
    expect(validateBibliotecaDigitalFile({ ...valid, header: text('não é pdf') })).toContain('não corresponde');
    expect(validateBibliotecaDigitalFile({ name: 'texto.txt', type: 'text/plain', size: 2, header: bytes(0xff, 0xfe) })).toContain('não corresponde');
  });
});
