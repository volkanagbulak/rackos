export const COVER_COLORS = ['#6B2E2E', '#2F4858', '#2D4A3A', '#7A4B3A', '#8C6A2F', '#3D3A6B', '#4A5568', '#1C1B19'];

/** Stable cover color picked from the title, so a book without a cover keeps its color. */
export function colorForTitle(title: string): string {
  let h = 0;
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) >>> 0;
  return COVER_COLORS[h % COVER_COLORS.length];
}

export const upperTr = (s: string) => s.toLocaleUpperCase('tr-TR');
export const lowerTr = (s: string) => s.toLocaleLowerCase('tr-TR');

/** "Türk klasikleri" -> "TÜRK_KLASİKLERİ" */
export const terminalName = (s: string) => upperTr(s.trim()).replace(/\s+/g, '_');

export const recNo = (id: number) => `REC//${String(id).padStart(4, '0')}`;

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO -> 08.11.2026 */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** ISO -> 08.11 */
export function fmtShort(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

/** "08.11.2026" -> ISO at local noon, or null if invalid. */
export function parseTrDate(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12);
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return null;
  return d.toISOString();
}

export function daysBetween(a: string, b: string): number {
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000));
}

export const fmtInt = (n: number) => n.toLocaleString('tr-TR');

/** Turkish-aware contains match for search. */
export const matches = (hay: string | null | undefined, needle: string) =>
  !!hay && lowerTr(hay).includes(lowerTr(needle));
