const knownPublicCoverHosts = new Set([
  'books.google.com',
  'books.googleusercontent.com',
  'covers.openlibrary.org',
]);

export function getPublicBookCoverUrl(value: string | null | undefined) {
  const source = value?.trim();
  if (!source) return null;
  if (source.startsWith('/brand/') && !source.includes('\\')) return source;

  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;

  const hostname = url.hostname.toLowerCase();
  if (knownPublicCoverHosts.has(hostname)) return url.toString();

  const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (supabaseHost) {
    try {
      const configuredHost = new URL(supabaseHost).hostname.toLowerCase();
      if (hostname === configuredHost && url.pathname.startsWith('/storage/v1/object/public/')) return url.toString();
    } catch {
      return null;
    }
  }
  return null;
}
