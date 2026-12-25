import { getPublicLibraryModsRecord } from '@/lib/biblioteca/public-biblioteca';
import { serializeModsRecord } from '@/lib/biblioteca/mods-xml';

export const dynamic = 'force-dynamic';
const MAX_RESPONSE_BYTES = 128_000;

function responseError(status: number, message: string) {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return responseError(404, 'Registro bibliográfico não encontrado.');
  }

  try {
    const book = await getPublicLibraryModsRecord(id);
    if (!book) return responseError(404, 'Registro bibliográfico não encontrado.');
    const xml = serializeModsRecord(book);
    if (Buffer.byteLength(xml, 'utf8') > MAX_RESPONSE_BYTES) {
      return responseError(413, 'O registro MODS excedeu o limite de 128 KB.');
    }
    return new Response(xml, {
      headers: {
        'Content-Type': 'application/mods+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=60',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return responseError(503, 'Registro MODS temporariamente indisponível.');
  }
}
