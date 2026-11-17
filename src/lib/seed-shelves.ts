import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting, setSetting } from './db';

/**
 * One-time shelf setup from the photos of the bookcase (17.11.2026):
 * series, two İthaki collections and one shelf per author with 2+ books.
 * Only creates shelves and files books that are already in the app; it never adds books.
 */
const KEY = 'seed_shelves_20261117';

type Seed = { shelf: string; titles?: string[]; author?: string };

const SERIES: Seed[] = [
  // bilimkurgu / fantastik
  { shelf: 'enginlikserisi', titles: ["Caliban'ın Savaşı", 'Cibola Yanıyor', 'İntikam Oyunları', 'Leviathan Uyanıyor', 'Behemoth Savaşı'] },
  { shelf: 'dune', titles: ['Dune', 'Dune Mesihi', 'Dune Çocukları', 'Dune Tanrı İmparatoru'] },
  { shelf: 'vakif', titles: ['Vakıf', 'Vakıf ve İmparatorluk', 'İkinci Vakıf'] },
  { shelf: 'ender', titles: ["Ender'in Oyunu", 'Ölülerin Sözcüsü', 'Soykırım', 'Ender Sürgünde', 'Savaş Okulunda Yılbaşı', 'Aklın Çocukları'] },
  { shelf: 'radch', titles: ['Adalet', 'Kudret', 'Merhamet'] },
  { shelf: 'takeshikovacs', titles: ['Değiştirilmiş Karbon', 'Düşmüş Melekler', 'Dirilen Öfke'] },
  { shelf: 'metro', titles: ['Metro 2033', 'Metro 2034', 'Metro 2035'] },
  { shelf: 'kizilyukselis', titles: ['Kızıl Yükseliş', 'Altın Oğul', 'Sabah Yıldızı', 'Demir Altın'] },
  { shelf: 'witcher', titles: ['Son Dilek', 'Kader Kılıcı', 'Elflerin Kanı', 'Nefret Çağı', 'Ateşle İmtihan', 'Kırlangıç Kulesi'] },
  { shelf: 'ilahikentler', titles: ['Merdivenler Kenti', 'Kılıçlar Kenti', 'Mucizeler Kenti'] },
  { shelf: 'buzveates', titles: ['Ejderhaların Dansı'] },
  // distopya / gençlik
  { shelf: '5dalga', titles: ['5. Dalga', 'Sonsuz Deniz', 'Son Yıldız'] },
  { shelf: 'efsane', titles: ['Efsane', 'Deha', 'Şampiyon'] },
  { shelf: 'piyon', titles: ['Piyon', 'Vezir', 'Şah'] },
  { shelf: 'kankirmiziyol', titles: ['Kan Kırmızı Yol', 'Asi Yürek', 'Yeni Cennet'] },
  { shelf: 'cember', titles: ['Siyah', 'Kırmızı', 'Beyaz', 'Yeşil'] },
  { shelf: 'yasakli', titles: ['Yasaklı', 'Ölümlü', 'Hükümdar'] },
  // polisiye / gerilim
  { shelf: 'robertlangdon', titles: ['Melekler ve Şeytanlar', 'Da Vinci Şifresi', 'Kayıp Sembol', 'Cehennem', 'Başlangıç', 'Sırların Sırrı'] },
  { shelf: 'davegurney', titles: ['Aklından Bir Sayı Tut', 'Gözlerini Sımsıkı Kapat', 'Şeytanı Uyandırma', 'Peter Pan Ölmeli', 'Kurt Gölü', 'Fırtınada Yanacaksın', 'Tepenin Laneti', 'Yılan Avı'] },
  { shelf: 'rizzoliisles', titles: ['Cerrah', 'Çırak', 'Buz Gibi Soğuk', 'Mefisto Kulübü', 'Sessiz Kız', 'Ruh Koleksiyoncusu'] },
  { shelf: 'maevekerrigan', titles: ['5. Kurban', 'Sessiz Kurban', 'Parafili', 'Sakın Hata Yapma', '11. Kat', 'Ölülerin Konuşmasına İzin Ver', 'Acımasız', 'Ölüme Terk Edilenler'] },
  { shelf: 'psikiyatrist', titles: ['Psikiyatrist', 'Psikiyatrist 2'] },
  { shelf: 'morvan', titles: ['Lontano', "Kongo'ya Ağıt"] },
  // koleksiyonlar
  {
    shelf: 'ithakibilimkurgu',
    titles: [
      'Yenilmez', 'Dünyalar Savaşı', 'Bitmeyen Savaş', 'Ay Zalim Bir Sevgilidir', 'Çocukluğun Sonu', 'Cesur Yeni Dünya',
      'Zaman Makinesi', '2001: Bir Uzay Destanı', 'Ben, Robot', 'Kaplan! Kaplan!', "Doktor Moreau'nun Adası",
      "Pazartesi Cumartesiden Başlar", 'Sürgün Gezegeni', 'Tanrı Olmak Zor İş', 'Frankenstein', 'Su Adamı', 'Fahrenheit 451',
      'Kıyamete Bir Milyar Yıl', 'Bir Mars Destanı', 'Maymunlar Gezegeni', 'Ben, Efsane', 'Yıkıma Giden Adam', 'Işık Tanrısı',
      'Yıldız Gemisi Askerleri', "Arcturus'a Yolculuk", 'Uzaktan Kumandalı Kız', 'Anlatış', 'Resimli Adam', 'Görünmez Adam',
    ],
  },
  {
    shelf: 'ithakikorku',
    titles: [
      'Uğursuz Bir Şey Geliyor Bu Yana', 'Melezler', 'Yüce Tanrı Pan', "Nantucketlı Arthur Gordon Pym'in Öyküsü",
      'Uykulu Kuytu Söylencesi', 'Deliliğin Dağlarında', "Cthulhu'nun Çağrısı", 'Yürek Burgusu', 'Dracula',
    ],
  },
];

const AUTHORS: [string, string][] = [
  ['wulfdorn', 'Wulf Dorn'], ['grange', 'Grangé'], ['janecasey', 'Jane Casey'], ['tessgerritsen', 'Tess Gerritsen'],
  ['johnverdon', 'John Verdon'], ['danbrown', 'Dan Brown'], ['agathachristie', 'Agatha Christie'], ['teddekker', 'Ted Dekker'],
  ['toscalee', 'Tosca Lee'], ['sapkowski', 'Sapkowski'], ['orsonscottcard', 'Orson Scott Card'], ['frankherbert', 'Frank Herbert'],
  ['jamessacorey', 'James S. A. Corey'], ['asimov', 'Asimov'], ['raybradbury', 'Ray Bradbury'], ['hgwells', 'H. G. Wells'],
  ['annleckie', 'Ann Leckie'], ['rickyancey', 'Rick Yancey'], ['aimeecarter', 'Aimée Carter'], ['marielu', 'Marie Lu'],
  ['piercebrown', 'Pierce Brown'], ['moirayoung', 'Moira Young'], ['richardkmorgan', 'Richard K. Morgan'],
  ['robertjacksonbennett', 'Robert Jackson Bennett'], ['glukhovsky', 'Glukhovsky'], ['strugatski', 'Strugatski'],
  ['arthurcclarke', 'Arthur C. Clarke'], ['ursulakleguin', 'Le Guin'], ['heinlein', 'Heinlein'], ['alfredbester', 'Alfred Bester'],
  ['lovecraft', 'Lovecraft'], ['andyweir', 'Andy Weir'], ['soneryalcin', 'Soner Yalçın'], ['kafka', 'Kafka'],
  ['dostoyevski', 'Dostoyevski'],
];

/** Lowercase, Turkish letters folded to ASCII, everything but letters and digits dropped. */
export function fold(s: string | null | undefined): string {
  return (s ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîûéèëáàäíóú]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u', é: 'e', è: 'e', ë: 'e', á: 'a', à: 'a', ä: 'a', í: 'i', ó: 'o', ú: 'u' })[c] ?? c)
    .replace(/[^a-z0-9]/g, '');
}

export async function seedShelves(db: SQLiteDatabase): Promise<void> {
  if (await getSetting(db, KEY)) return;

  const shelves = await db.getAllAsync<{ id: number; name: string }>('SELECT id, name FROM shelves');
  const byName = new Map(shelves.map((s) => [fold(s.name), s.id]));
  const books = await db.getAllAsync<{ id: number; title: string; author: string | null }>('SELECT id, title, author FROM books');

  await db.withTransactionAsync(async () => {
    const shelfId = async (name: string) => {
      const key = fold(name);
      const have = byName.get(key) ?? byName.get(`${key}serisi`);
      if (have) return have;
      const res = await db.runAsync('INSERT INTO shelves (name, created_at) VALUES (?, ?)', name, new Date().toISOString());
      byName.set(key, res.lastInsertRowId);
      return res.lastInsertRowId;
    };
    const file = (bookId: number, sid: number) =>
      db.runAsync('INSERT OR IGNORE INTO book_shelves (book_id, shelf_id) VALUES (?, ?)', bookId, sid);

    for (const s of SERIES) {
      const sid = await shelfId(s.shelf);
      const wanted = new Set((s.titles ?? []).map(fold));
      for (const b of books) if (wanted.has(fold(b.title))) await file(b.id, sid);
    }
    for (const [name, author] of AUTHORS) {
      const sid = await shelfId(name);
      const key = fold(author);
      for (const b of books) if (fold(b.author).includes(key)) await file(b.id, sid);
    }
  });

  await setSetting(db, KEY, new Date().toISOString());
}
