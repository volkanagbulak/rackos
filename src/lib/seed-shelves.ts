import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting, setSetting } from './db';

/**
 * One-time shelf setup (26.11.2026), the list agreed with Volkan:
 * - series: books that follow one character or one story, checked against the series lists online
 * - collections: a publisher's series (İthaki Bilimkurgu Klasikleri, İndigo Dünya Klasikleri…)
 * - author: Wulf Dorn and Grangé, whose books are on no series shelf
 *
 * Runs once: fixes a few wrong book records, replaces every shelf with this list and files the books.
 * After that it does nothing; new books are put on shelves by hand.
 */
const KEY = 'shelves_setup_20261126';

type ShelfSeed = {
  name: string;
  /** Matched on the whole title or the part before a subtitle ("Ateşle İmtihan-The Witcher 5"). */
  titles?: string[];
  /** The book's author must also contain this (for short titles like "Siyah" or "Pİ"). */
  author?: string;
  /** Only books from this publisher. */
  publisher?: string;
  /** Every book from `publisher`, no title list. */
  wholePublisher?: boolean;
  /** Every book of this author. */
  byAuthor?: string;
};

export const SHELVES: ShelfSeed[] = [
  // ---------- series ----------
  {
    name: 'Rizzoli & Isles',
    author: 'Tess Gerritsen',
    titles: ['Cerrah', 'Çırak', 'Günahkar', 'İkiz Bedenler', 'Siliniş', 'Mefisto Kulübü', 'Ruh Koleksiyoncusu', 'Buz Gibi Soğuk', 'Sessiz Kız', 'Sona Kalan', 'Diriliş', 'Bir Sır Biliyorum', 'Dinle Beni'],
  },
  {
    name: 'Maeve Kerrigan',
    author: 'Jane Casey',
    titles: ['5. Kurban', 'Acımasız', 'Sessiz Kurban', 'Ölümün Soğuk Sesi', 'Sakın Hata Yapma', '11. Kat', 'Ölülerin Konuşmasına İzin Ver', 'Parafili', 'Ölüme Terk Edilenler', 'Çıkmaz', 'Gizli Oda'],
  },
  {
    name: 'Dave Gurney',
    author: 'John Verdon',
    titles: ['Aklından Bir Sayı Tut', 'Gözlerini Sımsıkı Kapat', 'Şeytanı Uyandırma', 'Peter Pan Ölmeli', 'Kurt Gölü', 'Fırtınada Yanacaksın', 'Tepenin Laneti', 'Yılan Avı'],
  },
  {
    name: 'Ender',
    author: 'Orson Scott Card',
    titles: ["Ender'in Oyunu", 'Ölülerin Sözcüsü', 'Soykırım', 'Aklın Çocukları', 'Savaş Okulunda Yılbaşı', 'Ender Sürgünde', 'Gölgedeki Ender'],
  },
  {
    name: 'The Witcher',
    author: 'Sapkowski',
    titles: ['Son Dilek', 'Kader Kılıcı', 'Elflerin Kanı', 'Nefret Çağı', 'Ateşle İmtihan', 'Kırlangıç Kulesi', 'Göl Hanımı', 'Fırtına Mevsimi'],
  },
  {
    name: 'Robert Langdon',
    author: 'Dan Brown',
    titles: ['Melekler ve Şeytanlar', 'Da Vinci Şifresi', 'Kayıp Sembol', 'Cehennem', 'Başlangıç', 'Sırların Sırrı'],
  },
  {
    name: 'Enginlik',
    author: 'Corey',
    titles: ['Leviathan Uyanıyor', 'Leviathan Wakes', "Caliban'ın Savaşı", 'Behemoth Savaşı', 'Cibola Yanıyor', 'İntikam Oyunları', "Babil'in Külleri", 'Persepolis Yükseliyor', "Tiamat'ın Gazabı", 'Leviathan Düşüyor'],
  },
  { name: 'Dune', author: 'Frank Herbert', titles: ['Dune', 'Dune Mesihi', 'Dune Çocukları', 'Dune Tanrı İmparatoru', "Dune'un Sapkınları", "Dune'un Rahibeler Meclisi"] },
  // "Sabah Yıldızı-Kızıl İsyan 3" has no author in the app, so no author check here
  { name: 'Kızıl İsyan', titles: ['Kızıl Yükseliş', 'Altın Oğul', 'Sabah Yıldızı', 'Demir Altın', 'Karanlık Çağ', 'Işık Çağı'] },
  { name: 'Çember', author: 'Ted Dekker', titles: ['Siyah', 'Kırmızı', 'Beyaz', 'Yeşil'] },
  // Ted Dekker & Tosca Lee
  { name: 'Faniler Kitabı', titles: ['Yasaklı', 'Ölümlü', 'Hükümdar'] },
  { name: 'Vakıf', author: 'Asimov', titles: ['Vakıf', 'Vakıf ve İmparatorluk', 'İkinci Vakıf'] },
  { name: 'Radch', author: 'Ann Leckie', titles: ['Adalet', 'Kudret', 'Merhamet'] },
  { name: 'Metro', author: 'Glukhovsky', titles: ['Metro 2033', 'Metro 2034', 'Metro 2035'] },
  { name: 'İlahi Kentler', author: 'Robert Jackson Bennett', titles: ['Kılıçlar Kenti', 'Mucizeler Kenti', 'Merdivenler Kenti'] },
  { name: '5. Dalga', author: 'Rick Yancey', titles: ['5. Dalga', 'Sonsuz Deniz', 'Son Yıldız'] },
  { name: 'Efsane', author: 'Marie Lu', titles: ['Efsane', 'Deha', 'Şampiyon'] },
  { name: 'Piyon', author: 'Carter', titles: ['Piyon', 'Vezir', 'Şah'] },
  { name: 'Takeshi Kovacs', author: 'Richard K. Morgan', titles: ['Değiştirilmiş Karbon', 'Düşmüş Melekler', 'Dirilen Öfke'] },
  { name: 'Fİ-Çİ-Pİ', author: 'Akilah Azra Kohen', titles: ['Fİ', 'Çİ', 'Pİ'] },
  { name: 'Wallander', author: 'Mankell', titles: ['Karanlık Yüz'] },

  // ---------- collections ----------
  {
    name: 'İthaki Bilimkurgu Klasikleri',
    publisher: 'İthaki',
    titles: [
      'Yenilmez', 'Dünyalar Savaşı', 'Bitmeyen Savaş', 'Ay Zalim Bir Sevgilidir', 'Çocukluğun Sonu', 'Cesur Yeni Dünya',
      'Zaman Makinesi', '2001: Bir Uzay Destanı', 'Ben, Robot', 'Kaplan! Kaplan!', "Doktor Moreau'nun Adası", "Dr. Moreau'nun Adası",
      'Pazartesi Cumartesiden Başlar', 'Sürgün Gezegeni', 'Tanrı Olmak Zor İş', 'Frankenstein', 'Su Adamı', 'Fahrenheit 451',
      'Kıyamete Bir Milyar Yıl', 'Bir Mars Destanı', 'Maymunlar Gezegeni', 'Ben, Efsane', 'Yıkıma Giden Adam', 'Işık Tanrısı',
      'Yıldız Gemisi Askerleri', "Arcturus'a Yolculuk", 'Uzaktan Kumandalı Kız', 'Anlatış', 'Resimli Adam', 'Görünmez Adam',
      'Mars Yıllıkları', 'Yakma Zevki', 'Bu Ölümsüz',
    ],
  },
  {
    name: 'İthaki Karanlık Kitaplık',
    publisher: 'İthaki',
    titles: [
      'Uğursuz Bir Şey Geliyor Bu Yana', 'Melezler', 'Yüce Tanrı Pan', "Nantucketlı Arthur Gordon Pym'in Öyküsü",
      'Uykulu Kuytu Söylencesi', 'Deliliğin Dağlarında', "Cthulhu'nun Çağrısı", 'Yürek Burgusu', 'Dracula',
    ],
  },
  { name: 'İndigo Dünya Klasikleri', publisher: 'İndigo', wholePublisher: true },
  { name: 'Hasan Ali Yücel Klasikleri', titles: ['Böyle Söyledi Zerdüşt', 'Toplum Sözleşmesi', 'Mutlu Yaşam Üzerine', 'Nasıl Ölünür?'] },
  { name: 'İş Bankası Modern Klasikler', publisher: 'İş Bankası', titles: ['Ermiş', 'Gezgin', 'Meczup', 'Ermişin Bahçesi'] },
  { name: 'Can Klasikler', titles: ['Mutlu Olma Sanatı', 'İnsancıklar', 'Sıra Dışı Bir Olay'] },

  // ---------- authors ----------
  { name: 'Wulf Dorn', byAuthor: 'Wulf Dorn' },
  { name: 'Jean-Christophe Grangé', byAuthor: 'Grangé' },
];

/** Lowercase, Turkish letters folded to ASCII, everything but letters and digits dropped. */
export function fold(s: string | null | undefined): string {
  return (s ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîûéèëáàäíóú]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u', é: 'e', è: 'e', ë: 'e', á: 'a', à: 'a', ä: 'a', í: 'i', ó: 'o', ú: 'u' })[c] ?? c)
    .replace(/[^a-z0-9]/g, '');
}

/** The title as written, and the part before a subtitle. */
function titleKeys(title: string): string[] {
  return [fold(title), fold(title.split(/\s*(?:-|–|:)\s*/)[0])];
}

type Row = { id: number; title: string; author: string | null; publisher: string | null };

function matches(s: ShelfSeed, b: Row): boolean {
  if (s.byAuthor) return fold(b.author).includes(fold(s.byAuthor));
  if (s.publisher && !fold(b.publisher).includes(fold(s.publisher))) return false;
  if (s.wholePublisher) return true;
  if (s.author && !fold(b.author).includes(fold(s.author))) return false;
  const wanted = new Set((s.titles ?? []).map(fold));
  return titleKeys(b.title).some((k) => wanted.has(k));
}

/** Wrong records found while checking the library (26.11.2026). */
async function fixRecords(db: SQLiteDatabase, books: Row[]): Promise<void> {
  const ISBANK = 'İş Bankası Kültür Yayınları';
  const changed: Row[] = [];
  for (const b of books) {
    const before = `${b.title}|${b.author}|${b.publisher}`;
    const t = fold(b.title);
    const a = fold(b.author);
    // the translator was saved as the author
    if (t === 'ermis' || t === 'ermisinbahcesi') b.author = 'Halil Cibran';
    if (a === 'adetvartanyan') b.author = 'Aret Vartanyan';
    if (t === 'siradisibirolay' && !b.author) b.author = 'Fyodor Mihayloviç Dostoyevski';
    if (t.startsWith('mutluyasamuzerine')) b.publisher = ISBANK;
    // the Zola title was saved with broken characters
    if (a.includes('zola') && t.includes('hasanaliy')) {
      b.title = 'Nasıl Ölünür? - Hasan Ali Yücel Klasikleri';
      b.publisher = ISBANK;
    }
    if (`${b.title}|${b.author}|${b.publisher}` !== before) changed.push(b);
  }
  // only the handful of rows that changed; one bridge call per row is slow on the phone
  for (const b of changed) {
    await db.runAsync('UPDATE books SET title = ?, author = ?, publisher = ? WHERE id = ?', b.title, b.author, b.publisher, b.id);
  }
}

export async function seedShelves(db: SQLiteDatabase): Promise<void> {
  if (await getSetting(db, KEY)) return;

  const books = await db.getAllAsync<Row>('SELECT id, title, author, publisher FROM books');
  const base = Date.now();

  await db.withTransactionAsync(async () => {
    await fixRecords(db, books);
    await db.runAsync('DELETE FROM book_shelves');
    await db.runAsync('DELETE FROM shelves');

    const links: string[] = [];
    for (const [i, s] of SHELVES.entries()) {
      // created_at keeps the shelves in this order on the RAFLAR screen
      const res = await db.runAsync('INSERT INTO shelves (name, created_at) VALUES (?, ?)', s.name, new Date(base + i).toISOString());
      for (const b of books) if (matches(s, b)) links.push(`(${Number(b.id)}, ${Number(res.lastInsertRowId)})`);
    }
    // all links in one statement instead of one call per book
    if (links.length) await db.execAsync(`INSERT OR IGNORE INTO book_shelves (book_id, shelf_id) VALUES ${links.join(', ')}`);
  });

  await setSetting(db, KEY, new Date().toISOString());
}
