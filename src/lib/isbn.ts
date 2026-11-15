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

/** Looks the ISBN up on Google Books, then Open Library. Fills gaps from the second source. */
export async function lookupIsbn(isbn: string): Promise<LookupResult | null> {
  const g = await fromGoogle(isbn).catch(() => null);
  if (g && g.coverUrl && g.pageCount) return g;
  const o = await fromOpenLibrary(isbn).catch(() => null);
  if (!g) return o;
  if (!o) return g;
  return {
    title: g.title,
    author: g.author ?? o.author,
    publisher: g.publisher ?? o.publisher,
    pageCount: g.pageCount ?? o.pageCount,
    coverUrl: g.coverUrl ?? o.coverUrl,
  };
}
