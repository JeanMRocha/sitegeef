export const BIBLIOTECA_DIGITAL_MAX_FILE_SIZE = 50 * 1024 * 1024;

const FORMATOS = {
  pdf: { mime: ['application/pdf'], kind: 'pdf' },
  rtf: { mime: ['application/rtf', 'text/rtf'], kind: 'rtf' },
  txt: { mime: ['text/plain'], kind: 'text' },
  odt: { mime: ['application/vnd.oasis.opendocument.text'], kind: 'zip' },
  odp: { mime: ['application/vnd.oasis.opendocument.presentation'], kind: 'zip' },
  ods: { mime: ['application/vnd.oasis.opendocument.spreadsheet'], kind: 'zip' },
  doc: { mime: ['application/msword'], kind: 'ole' },
  xls: { mime: ['application/vnd.ms-excel'], kind: 'ole' },
  ppt: { mime: ['application/vnd.ms-powerpoint'], kind: 'ole' },
  avi: { mime: ['video/x-msvideo'], kind: 'avi' },
  mpeg: { mime: ['video/mpeg'], kind: 'mpeg' },
  mp4: { mime: ['video/mp4'], kind: 'mp4' },
  mkv: { mime: ['video/x-matroska'], kind: 'mkv' },
  wmv: { mime: ['video/x-ms-wmv'], kind: 'asf' },
  jpg: { mime: ['image/jpeg'], kind: 'jpeg' },
  jpeg: { mime: ['image/jpeg'], kind: 'jpeg' },
  png: { mime: ['image/png'], kind: 'png' },
  gif: { mime: ['image/gif'], kind: 'gif' },
  ogg: { mime: ['audio/ogg', 'video/ogg'], kind: 'ogg' },
  mp3: { mime: ['audio/mpeg'], kind: 'mp3' },
  wma: { mime: ['audio/x-ms-wma'], kind: 'asf' },
  csv: { mime: ['text/csv', 'application/vnd.ms-excel'], kind: 'text' },
} as const;

export type BibliotecaDigitalFormat = keyof typeof FORMATOS;

export function resolveBibliotecaDigitalFormat(name: string, type: string) {
  const extension = name.split('.').pop()?.toLowerCase() as BibliotecaDigitalFormat | undefined;
  if (!extension || !(extension in FORMATOS)) return null;
  const formato = FORMATOS[extension];
  if (!(formato.mime as readonly string[]).includes(type.toLowerCase())) return null;
  return { extension, mimeType: type.toLowerCase(), kind: formato.kind };
}

function hasBytes(header: Uint8Array, values: number[], offset = 0) {
  return values.every((value, index) => header[offset + index] === value);
}

function hasText(header: Uint8Array, value: string, offset = 0) {
  return new TextDecoder().decode(header.slice(offset, offset + value.length)) === value;
}

function hasValidSignature(kind: (typeof FORMATOS)[BibliotecaDigitalFormat]['kind'], header: Uint8Array) {
  switch (kind) {
    case 'pdf': return hasText(header, '%PDF-');
    case 'rtf': return hasText(header, '{\\rtf');
    case 'text': return !header.includes(0) && (() => { try { new TextDecoder('utf-8', { fatal: true }).decode(header); return true; } catch { return false; } })();
    case 'zip': return hasBytes(header, [0x50, 0x4b, 0x03, 0x04]);
    case 'ole': return hasBytes(header, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case 'avi': return hasText(header, 'RIFF') && hasText(header, 'AVI ', 8);
    case 'mpeg': return hasBytes(header, [0, 0, 1]) && header.length >= 4;
    case 'mp4': return hasText(header, 'ftyp', 4);
    case 'mkv': return hasBytes(header, [0x1a, 0x45, 0xdf, 0xa3]);
    case 'asf': return hasBytes(header, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0xa6, 0xd9, 0x00, 0xaa, 0x00, 0x62, 0xce, 0x6c]);
    case 'jpeg': return hasBytes(header, [0xff, 0xd8, 0xff]);
    case 'png': return hasBytes(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'gif': return hasText(header, 'GIF87a') || hasText(header, 'GIF89a');
    case 'ogg': return hasText(header, 'OggS');
    case 'mp3': return hasText(header, 'ID3') || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0);
  }
}

export function validateBibliotecaDigitalFile(input: { name: string; type: string; size: number; header: Uint8Array }) {
  if (!input.size || input.size > BIBLIOTECA_DIGITAL_MAX_FILE_SIZE) return 'Selecione um arquivo de até 50 MB.';
  const formato = resolveBibliotecaDigitalFormat(input.name, input.type);
  if (!formato) return 'Formato não aceito. Consulte a lista de formatos permitidos.';
  if (!hasValidSignature(formato.kind, input.header)) return 'O conteúdo enviado não corresponde ao formato declarado.';
  return null;
}
