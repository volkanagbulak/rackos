// Export the whole library as a JSON file, and import shelves (series/collection tags) back from one.
// Uses expo-file-system's own picker, so no new native module: ships with an EAS update.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import { exportDb, type Tables } from './snapshot';

const FORMAT = 'rackos-export';

export interface ExportFile {
  format: typeof FORMAT;
  version: 1;
  exported_at: string;
  tables: Tables;
}

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

async function writeJson(file: File, data: unknown): Promise<void> {
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(data, null, 1));
}

/** Writes the whole database to a JSON file and opens Android's share menu. */
export async function exportLibrary(db: SQLiteDatabase): Promise<void> {
  const data: ExportFile = { format: FORMAT, version: 1, exported_at: new Date().toISOString(), tables: await exportDb(db) };
  const file = new File(Paths.cache, `rackos-${stamp()}.json`);
  await writeJson(file, data);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'RACK//OS dışa aktar' });
}

/** Opens the file picker and reads a RACK//OS export. Null when cancelled. */
export async function pickExport(): Promise<ExportFile | null> {
  const r = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', '*/*'] });
  if (r.canceled || !r.result) return null;
  let data: ExportFile;
  try {
    data = JSON.parse(await r.result.text());
  } catch {
    throw new Error('Dosya okunamadı ya da JSON değil.');
  }
  if (data?.format !== FORMAT || !data.tables) throw new Error('Bu dosya bir RACK//OS dışa aktarımı değil.');
  return data;
}

export interface ImportPlan {
  shelves: number;
  links: number;
  /** Links whose book is not on this phone (deleted or never added); skipped. */
  missing: number;
}

type ShelfRow = { id: number; name: string; created_at: string };
type LinkRow = { book_id: number; shelf_id: number };

export async function planShelfImport(db: SQLiteDatabase, data: ExportFile): Promise<ImportPlan> {
  const shelves = (data.tables.shelves ?? []) as ShelfRow[];
  const links = (data.tables.book_shelves ?? []) as LinkRow[];
  const bookIds = new Set((await db.getAllAsync<{ id: number }>('SELECT id FROM books')).map((r) => r.id));
  const shelfIds = new Set(shelves.map((s) => s.id));
  const ok = links.filter((l) => bookIds.has(l.book_id) && shelfIds.has(l.shelf_id)).length;
  return { shelves: shelves.length, links: ok, missing: links.length - ok };
}

/**
 * Replaces only the shelves and which book is on which shelf. Books, reading progress, loans and
 * quotes on the phone are left alone. A copy of the current database is kept in the app folder first.
 */
export async function importShelves(db: SQLiteDatabase, data: ExportFile): Promise<void> {
  const safety: ExportFile = { format: FORMAT, version: 1, exported_at: new Date().toISOString(), tables: await exportDb(db) };
  await writeJson(new File(Paths.document, `rackos-ice-aktarma-oncesi-${stamp()}.json`), safety);

  const shelves = (data.tables.shelves ?? []) as ShelfRow[];
  const links = (data.tables.book_shelves ?? []) as LinkRow[];
  const bookIds = new Set((await db.getAllAsync<{ id: number }>('SELECT id FROM books')).map((r) => r.id));
  const shelfIds = new Set(shelves.map((s) => s.id));

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM book_shelves');
    await db.runAsync('DELETE FROM shelves');
    for (const s of shelves) {
      await db.runAsync('INSERT INTO shelves (id, name, created_at) VALUES (?, ?, ?)', s.id, s.name, s.created_at ?? new Date().toISOString());
    }
    for (const l of links) {
      if (!bookIds.has(l.book_id) || !shelfIds.has(l.shelf_id)) continue;
      await db.runAsync('INSERT OR IGNORE INTO book_shelves (book_id, shelf_id) VALUES (?, ?)', l.book_id, l.shelf_id);
    }
  });
}
