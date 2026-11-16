export type Status = 'okunacak' | 'okunuyor' | 'okundu' | 'yarim';

/** Whose copy the book is. */
export type Owner = 'volkan' | 'kubra';

export type Mood = 'huzur' | 'huzun' | 'carpici' | 'gergin' | 'ask';

export interface Book {
  id: number;
  isbn: string | null;
  title: string;
  author: string | null;
  publisher: string | null;
  page_count: number | null;
  cover_uri: string | null;
  /** Internet address the cover was downloaded from; null for your own photos. */
  cover_source: string | null;
  cover_color: string;
  status: Status;
  owner: Owner;
  current_page: number;
  started_at: string | null;
  finished_at: string | null;
  mood: Mood | null;
  notes: string | null;
  created_at: string;
}

/** A book row plus its active loan, if any. */
export interface BookRow extends Book {
  loan_person: string | null;
  loan_lent_at: string | null;
}

export interface Loan {
  id: number;
  book_id: number;
  person: string;
  lent_at: string;
  due_at: string | null;
  note: string | null;
  returned_at: string | null;
}

export interface Shelf {
  id: number;
  name: string;
  created_at: string;
}

export interface Quote {
  id: number;
  book_id: number;
  text: string;
  page: number | null;
  created_at: string;
}

export type ActivityKind = 'add' | 'page' | 'status' | 'loan' | 'return';

export interface Activity {
  id: number;
  book_id: number | null;
  kind: ActivityKind;
  value: string | null;
  created_at: string;
  book_title: string | null;
}

export interface LookupResult {
  title: string;
  author: string | null;
  publisher: string | null;
  pageCount: number | null;
  coverUrl: string | null;
}
