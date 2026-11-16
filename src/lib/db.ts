import type { SQLiteDatabase } from 'expo-sqlite';

import { colorForTitle } from './format';
import type { Activity, ActivityKind, Book, BookRow, Loan, Mood, Owner, Quote, Shelf, Status } from './types';

const SCHEMA_VERSION = 3;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current >= SCHEMA_VERSION) return;
  if (current < 1) await createV1(db);
  if (current < 2) {
    // v2: where an internet cover came from, so backups can store the link instead of the image
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
    if (!cols.some((c) => c.name === 'cover_source')) await db.execAsync('ALTER TABLE books ADD COLUMN cover_source TEXT');
  }
  if (current < 3) {
    // v3: whose copy the book is; everything already in the library is Volkan's
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(books)');
    if (!cols.some((c) => c.name === 'owner')) await db.execAsync("ALTER TABLE books ADD COLUMN owner TEXT NOT NULL DEFAULT 'volkan'");
  }
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

async function createV1(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT,
      title TEXT NOT NULL,
      author TEXT,
      publisher TEXT,
      page_count INTEGER,
      cover_uri TEXT,
      cover_color TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'okunacak',
      current_page INTEGER NOT NULL DEFAULT 0,
      started_at TEXT,
      finished_at TEXT,
      mood TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_books_isbn ON books(isbn);
    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      person TEXT NOT NULL,
      lent_at TEXT NOT NULL,
      due_at TEXT,
      note TEXT,
      returned_at TEXT
    );
    CREATE TABLE IF NOT EXISTS shelves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS book_shelves (
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
      PRIMARY KEY (book_id, shelf_id)
    );
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      page INTEGER,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
      book_title TEXT,
      kind TEXT NOT NULL,
      value TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

const now = () => new Date().toISOString();

// ---------- books ----------

const BOOK_ROW_SQL = `
  SELECT b.*, l.person AS loan_person, l.lent_at AS loan_lent_at
  FROM books b
  LEFT JOIN loans l ON l.book_id = b.id AND l.returned_at IS NULL`;

export function listBooks(db: SQLiteDatabase): Promise<BookRow[]> {
  return db.getAllAsync<BookRow>(`${BOOK_ROW_SQL} ORDER BY b.created_at DESC, b.id DESC`);
}

export function listBooksInShelf(db: SQLiteDatabase, shelfId: number): Promise<BookRow[]> {
  return db.getAllAsync<BookRow>(
    `${BOOK_ROW_SQL} JOIN book_shelves bs ON bs.book_id = b.id WHERE bs.shelf_id = ? ORDER BY b.created_at DESC, b.id DESC`,
    shelfId,
  );
}

export function getBook(db: SQLiteDatabase, id: number): Promise<BookRow | null> {
  return db.getFirstAsync<BookRow>(`${BOOK_ROW_SQL} WHERE b.id = ?`, id);
}

export function findByIsbn(db: SQLiteDatabase, isbn: string): Promise<BookRow | null> {
  return db.getFirstAsync<BookRow>(`${BOOK_ROW_SQL} WHERE b.isbn = ? ORDER BY b.id LIMIT 1`, isbn);
}

export interface NewBook {
  isbn?: string | null;
  title: string;
  author?: string | null;
  publisher?: string | null;
  page_count?: number | null;
  cover_uri?: string | null;
  cover_source?: string | null;
  cover_color?: string | null;
  status?: Status;
  owner?: Owner;
}

export async function addBook(db: SQLiteDatabase, b: NewBook): Promise<number> {
  const status = b.status ?? 'okunacak';
  const ts = now();
  const res = await db.runAsync(
    `INSERT INTO books (isbn, title, author, publisher, page_count, cover_uri, cover_source, cover_color, status, owner, started_at, finished_at, current_page, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    b.isbn ?? null,
    b.title.trim(),
    b.author?.trim() || null,
    b.publisher?.trim() || null,
    b.page_count ?? null,
    b.cover_uri ?? null,
    b.cover_source ?? null,
    b.cover_color ?? colorForTitle(b.title),
    status,
    b.owner ?? 'volkan',
    status === 'okunuyor' || status === 'okundu' ? ts : null,
    status === 'okundu' ? ts : null,
    status === 'okundu' ? (b.page_count ?? 0) : 0,
    ts,
  );
  const id = res.lastInsertRowId;
  await logActivity(db, id, b.title, 'add', null);
  return id;
}

export type BookPatch = Partial<
  Pick<
    Book,
    | 'isbn'
    | 'title'
    | 'author'
    | 'publisher'
    | 'page_count'
    | 'cover_uri'
    | 'cover_source'
    | 'cover_color'
    | 'owner'
    | 'current_page'
    | 'started_at'
    | 'finished_at'
    | 'mood'
    | 'notes'
  >
>;

export async function updateBook(db: SQLiteDatabase, id: number, patch: BookPatch): Promise<void> {
  const keys = Object.keys(patch) as (keyof BookPatch)[];
  if (keys.length === 0) return;
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => (patch[k] === undefined ? null : patch[k])) as (string | number | null)[];
  await db.runAsync(`UPDATE books SET ${sets} WHERE id = ?`, ...values, id);
}

/** Changes status and keeps dates and progress consistent with it. */
export async function setStatus(db: SQLiteDatabase, book: Book, status: Status): Promise<void> {
  if (book.status === status) return;
  const ts = now();
  const patch: BookPatch = {};
  if (status === 'okunuyor' && !book.started_at) patch.started_at = ts;
  if (status === 'okundu') {
    if (!book.started_at) patch.started_at = ts;
    patch.finished_at = ts;
    if (book.page_count) patch.current_page = book.page_count;
  }
  if (status !== 'okundu') patch.finished_at = null;
  await db.runAsync('UPDATE books SET status = ? WHERE id = ?', status, book.id);
  await updateBook(db, book.id, patch);
  await logActivity(db, book.id, book.title, 'status', status);
}

/** Saves the current page; finishing the last page marks the book as read. */
export async function setPage(db: SQLiteDatabase, book: Book, page: number): Promise<void> {
  const max = book.page_count ?? Number.MAX_SAFE_INTEGER;
  const p = Math.max(0, Math.min(page, max));
  const delta = p - book.current_page;
  await updateBook(db, book.id, { current_page: p });
  if (delta > 0) await logActivity(db, book.id, book.title, 'page', String(delta));
  if (book.status === 'okunacak' && p > 0) await setStatus(db, { ...book, current_page: p }, 'okunuyor');
  if (book.page_count && p >= book.page_count && book.status !== 'okundu') {
    await setStatus(db, { ...book, current_page: p }, 'okundu');
  }
}

export async function deleteBook(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM books WHERE id = ?', id);
}

// ---------- loans ----------

export function getActiveLoan(db: SQLiteDatabase, bookId: number): Promise<Loan | null> {
  return db.getFirstAsync<Loan>('SELECT * FROM loans WHERE book_id = ? AND returned_at IS NULL', bookId);
}

export async function lendBook(
  db: SQLiteDatabase,
  book: Book,
  person: string,
  dueAt: string | null,
  note: string | null,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO loans (book_id, person, lent_at, due_at, note) VALUES (?, ?, ?, ?, ?)',
    book.id,
    person.trim(),
    now(),
    dueAt,
    note?.trim() || null,
  );
  await logActivity(db, book.id, book.title, 'loan', person.trim());
}

export async function returnBook(db: SQLiteDatabase, book: Book): Promise<void> {
  const loan = await getActiveLoan(db, book.id);
  if (!loan) return;
  await db.runAsync('UPDATE loans SET returned_at = ? WHERE id = ?', now(), loan.id);
  await logActivity(db, book.id, book.title, 'return', loan.person);
}

export async function recentBorrowers(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ person: string }>(
    'SELECT person, MAX(lent_at) AS last FROM loans GROUP BY person ORDER BY last DESC LIMIT 4',
  );
  return rows.map((r) => r.person);
}

// ---------- shelves ----------

export function listShelves(db: SQLiteDatabase): Promise<Shelf[]> {
  return db.getAllAsync<Shelf>('SELECT * FROM shelves ORDER BY created_at');
}

export async function addShelf(db: SQLiteDatabase, name: string): Promise<number> {
  const res = await db.runAsync('INSERT INTO shelves (name, created_at) VALUES (?, ?)', name.trim(), now());
  return res.lastInsertRowId;
}

export async function renameShelf(db: SQLiteDatabase, id: number, name: string): Promise<void> {
  await db.runAsync('UPDATE shelves SET name = ? WHERE id = ?', name.trim(), id);
}

export async function deleteShelf(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM shelves WHERE id = ?', id);
}

export function shelvesOfBook(db: SQLiteDatabase, bookId: number): Promise<Shelf[]> {
  return db.getAllAsync<Shelf>(
    'SELECT s.* FROM shelves s JOIN book_shelves bs ON bs.shelf_id = s.id WHERE bs.book_id = ? ORDER BY s.name',
    bookId,
  );
}

export async function toggleShelf(db: SQLiteDatabase, bookId: number, shelfId: number, on: boolean): Promise<void> {
  if (on) {
    await db.runAsync('INSERT OR IGNORE INTO book_shelves (book_id, shelf_id) VALUES (?, ?)', bookId, shelfId);
  } else {
    await db.runAsync('DELETE FROM book_shelves WHERE book_id = ? AND shelf_id = ?', bookId, shelfId);
  }
}

// ---------- quotes ----------

export function quotesOfBook(db: SQLiteDatabase, bookId: number): Promise<Quote[]> {
  return db.getAllAsync<Quote>('SELECT * FROM quotes WHERE book_id = ? ORDER BY created_at DESC', bookId);
}

export function allQuotes(db: SQLiteDatabase): Promise<(Quote & { title: string; author: string | null })[]> {
  return db.getAllAsync(
    'SELECT q.*, b.title, b.author FROM quotes q JOIN books b ON b.id = q.book_id ORDER BY q.created_at DESC',
  );
}

export async function addQuote(db: SQLiteDatabase, bookId: number, text: string, page: number | null): Promise<void> {
  await db.runAsync(
    'INSERT INTO quotes (book_id, text, page, created_at) VALUES (?, ?, ?, ?)',
    bookId,
    text.trim(),
    page,
    now(),
  );
}

export async function deleteQuote(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM quotes WHERE id = ?', id);
}

// ---------- activity ----------

export async function logActivity(
  db: SQLiteDatabase,
  bookId: number,
  title: string,
  kind: ActivityKind,
  value: string | null,
): Promise<void> {
  await db.runAsync(
    'INSERT INTO activity (book_id, book_title, kind, value, created_at) VALUES (?, ?, ?, ?, ?)',
    bookId,
    title,
    kind,
    value,
    now(),
  );
}

export function recentActivity(db: SQLiteDatabase, limit: number): Promise<Activity[]> {
  return db.getAllAsync<Activity>(
    `SELECT a.id, a.book_id, a.kind, a.value, a.created_at, COALESCE(b.title, a.book_title) AS book_title
     FROM activity a LEFT JOIN books b ON b.id = a.book_id
     ORDER BY a.created_at DESC, a.id DESC LIMIT ?`,
    limit,
  );
}

/** Pages logged per local day since `fromIso`. */
export function pagesPerDay(db: SQLiteDatabase, fromIso: string): Promise<{ day: string; pages: number }[]> {
  return db.getAllAsync(
    `SELECT date(created_at, 'localtime') AS day, SUM(CAST(value AS INTEGER)) AS pages
     FROM activity WHERE kind = 'page' AND created_at >= ? GROUP BY day`,
    fromIso,
  );
}

// ---------- settings ----------

export async function getSetting(db: SQLiteDatabase, key: string): Promise<string | null> {
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return r?.value ?? null;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

export type { Mood };

/** Owner picked for the previous book, so a run of the same person's books needs one choice. */
export async function lastOwner(db: SQLiteDatabase): Promise<Owner> {
  return (await getSetting(db, 'last_owner')) === 'kubra' ? 'kubra' : 'volkan';
}

export function rememberOwner(db: SQLiteDatabase, owner: Owner): Promise<void> {
  return setSetting(db, 'last_owner', owner);
}
