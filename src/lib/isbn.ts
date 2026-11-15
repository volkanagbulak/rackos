import type { LookupResult } from './types';

/** Strips everything but digits and X; converts ISBN-10 to ISBN-13. Returns null if not a valid ISBN. */
export function normalizeIsbn(raw: string): string | null {
  const s = raw.replace(/[^0-9Xx]/g, '').toUpperCase();
  if (s.length === 13 && /^97[89]\d{10}$/.test(s) && isValid13(s)) return s;
  if (s.length === 10 && /^\d{9}[\dX]$/.test(s) && isValid10(s)) return to13(s);
  return null;
}

function isValid13(s: string): boolean {
  const sum = s
    .slice(0, 12)
    .split('')
    .reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(s[12]);
}

function isValid10(s: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
  return sum % 11 === 0;
}

function to13(s10: string): string {
  const core = '978' + s10.slice(0, 9);
  const sum = core.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return core + ((10 - (sum % 10)) % 10);
}

async function fetchJson(url: string, ms = 8000): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

interface GoogleVolume {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    pageCount?: number;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
}

async function fromGoogle(isbn: string): Promise<LookupResult | null> {
  const data = (await fetchJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`)) as {
    items?: GoogleVolume[];
  } | null;
  const v = data?.items?.[0]?.volumeInfo;
  if (!v?.title) return null;
  const thumb = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? null;
  return {
    title: v.title,
    author: v.authors?.join(', ') ?? null,
    publisher: v.publisher ?? null,
    pageCount: v.pageCount || null,
    coverUrl: thumb ? thumb.replace('http://', 'https://').replace('&edge=curl', '') : null,
  };
}

interface OpenLibraryBook {
  title?: string;
  authors?: { name: string }[];
  publishers?: { name: string }[];
  number_of_pages?: number;
  cover?: { large?: string; medium?: string };
}

async function fromOpenLibrary(isbn: string): Promise<LookupResult | null> {
  const key = `ISBN:${isbn}`;
  const data = (await fetchJson(
    `https://openlibrary.org/api/books?bibkeys=${key}&format=json&jscmd=data`,
  )) as Record<string, OpenLibraryBook> | null;
  const b = data?.[key];
  if (!b?.title) return null;
  return {
    title: b.title,
    author: b.authors?.map((a) => a.name).join(', ') ?? null,
    publisher: b.publishers?.[0]?.name ?? null,
    pageCount: b.number_of_pages ?? null,
    coverUrl: b.cover?.large ?? b.cover?.medium ?? null,
  };
}

const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

const decodeHtml = (t: string) =>
  t
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, ' ')
    .trim();

/** Text lines of an HTML page, tags removed. */
function htmlLines(html: string): string[] {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((l) => decodeHtml(l))
    .filter(Boolean);
}

/** Value after a "Label:" line, on the same line or the next one. */
function field(lines: string[], label: string): string | null {
  const i = lines.findIndex((l) => l.startsWith(label));
  if (i < 0) return null;
  const rest = lines[i].slice(label.length).trim();
  return rest || lines[i + 1] || null;
}

/** D&R: searching a barcode redirects to the product page. Best source for Turkish editions. */
export async function fromDR(isbn: string, ms = 7000): Promise<LookupResult | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(`https://www.dr.com.tr/search?q=${isbn}`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'tr-TR,tr;q=0.9' },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const canonical = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)?.[1] ?? '';
    const urunno = (res.url.match(/urunno=(\d+)/) ?? canonical.match(/urunno=(\d+)/))?.[1];
    if (!urunno) return null;
    const lines = htmlLines(html);
    if (!lines.some((l) => l.replace(/\D/g, '') === isbn)) return null; // make sure it is this barcode
    const pageTitle = decodeHtml(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const tm = pageTitle.match(/^(.*?)\s*\(([^)]*)\)\s*-\s*Fiyat/);
    const title = field(lines, 'Kitap Adı:') ?? tm?.[1] ?? null;
    if (!title) return null;
    const pages = Number(field(lines, 'Sayfa Sayısı:')?.replace(/\D/g, '') || '') || null;
    const og = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1];
    return {
      title,
      author: field(lines, 'Yazar:') ?? tm?.[2] ?? null,
      publisher: field(lines, 'Yayınevi:'),
      pageCount: pages,
      coverUrl: og ? decodeHtml(og) : `https://i.dr.com.tr/cache/500x400-0/originals/${urunno}-1.jpg`,
    };
  } finally {
    clearTimeout(t);
  }
}

const merge = (a: LookupResult, b: LookupResult): LookupResult => ({
  title: a.title,
  author: a.author ?? b.author,
  publisher: a.publisher ?? b.publisher,
  pageCount: a.pageCount ?? b.pageCount,
  coverUrl: a.coverUrl ?? b.coverUrl,
});

/** D&R first (Turkish editions), then Open Library and Google Books to fill gaps. */
export async function lookupIsbn(isbn: string): Promise<LookupResult | null> {
  const [d, o, g] = await Promise.all([
    fromDR(isbn).catch(() => null),
    fromOpenLibrary(isbn).catch(() => null),
    fromGoogle(isbn).catch(() => null),
  ]);
  const found = [d, g, o].filter((x): x is LookupResult => !!x);
  if (!found.length) return null;
  const r = found.reduce(merge);
  if (!r.coverUrl) r.coverUrl = await openLibraryCoverByIsbn(isbn).catch(() => null);
  return r;
}

/** Open Library often has a cover for the ISBN even when its book record has none. */
async function openLibraryCoverByIsbn(isbn: string, ms = 6000): Promise<string | null> {
  const url = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    // default=false makes it answer 404 instead of a blank placeholder image
    const res = await fetch(`${url}?default=false`, { method: 'HEAD', signal: ctrl.signal });
    return res.ok ? url : null;
  } finally {
    clearTimeout(t);
  }
}
