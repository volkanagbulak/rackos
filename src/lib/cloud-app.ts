// RACK//OS specifics for the cloud backup: the database plus the cover photos.
// Covers go to users/{uid}/covers/{file name} as small JPEGs (base64), since Cloud Storage
// is not available on the free Firebase plan.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { SQLiteDatabase } from 'expo-sqlite';
import { doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';

import { coversDir } from './covers';

export const APP_ID = 'rack';
export const APP_NAME = 'RACK//OS';

const MAX_DOC = 900_000;
const baseName = (uri: string) => decodeURIComponent(uri.split('?')[0].split('/').pop() ?? '');

export async function summarize(db: SQLiteDatabase) {
  const r = await db.getFirstAsync<{ b: number; s: number; c: number; q: number }>(
    `SELECT (SELECT COUNT(*) FROM books) AS b, (SELECT COUNT(*) FROM shelves) AS s,
            (SELECT COUNT(*) FROM books WHERE cover_uri LIKE 'file:%') AS c, (SELECT COUNT(*) FROM quotes) AS q`,
  );
  const b = r?.b ?? 0;
  return { empty: b === 0, text: `${b} kitap · ${r?.s ?? 0} raf · ${r?.c ?? 0} kapak · ${r?.q ?? 0} alıntı`, big: `${b} KİTAP` };
}

async function localCovers(db: SQLiteDatabase) {
  return (await db.getAllAsync<{ cover_uri: string }>("SELECT DISTINCT cover_uri FROM books WHERE cover_uri LIKE 'file:%'")).map((r) => r.cover_uri);
}

/** Uploads covers that are not in the cloud yet (remembered per account). */
export async function extraUpload(db: SQLiteDatabase, uid: string) {
  const fs = getFirestore();
  const key = `cloud.rack.covers.${uid}`;
  const done = new Set<string>(JSON.parse((await AsyncStorage.getItem(key)) ?? '[]'));
  for (const uri of await localCovers(db)) {
    const name = baseName(uri);
    if (!name || done.has(name)) continue;
    try {
      if (!new File(uri).exists) continue;
      const img = await ImageManipulator.manipulate(uri).resize({ width: 360 }).renderAsync();
      const out = await img.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
      if (!out.base64 || out.base64.length > MAX_DOC) continue;
      await setDoc(doc(fs, 'users', uid, 'covers', name), { d: out.base64 });
      done.add(name);
      await AsyncStorage.setItem(key, JSON.stringify([...done]));
    } catch {
      // try again with the next backup
    }
  }
}

/** Brings missing cover files back and points the books at this phone's covers folder. */
export async function extraRestore(db: SQLiteDatabase, uid: string) {
  const fs = getFirestore();
  const dir = coversDir();
  for (const uri of await localCovers(db)) {
    const name = baseName(uri);
    const target = new File(dir, name);
    try {
      if (!target.exists) {
        const snap = await getDoc(doc(fs, 'users', uid, 'covers', name));
        if (!snap.exists()) {
          await db.runAsync('UPDATE books SET cover_uri = NULL WHERE cover_uri = ?', uri);
          continue;
        }
        target.create();
        await target.write((snap.data() as { d: string }).d, { encoding: 'base64' });
      }
      if (target.uri !== uri) await db.runAsync('UPDATE books SET cover_uri = ? WHERE cover_uri = ?', target.uri, uri);
    } catch {
      // leave the book without its photo; the colour fallback shows
    }
  }
  // the covers we just wrote are in the cloud already
  const names = (await localCovers(db)).map(baseName);
  await AsyncStorage.setItem(`cloud.rack.covers.${uid}`, JSON.stringify(names));
}

export async function afterRestore(_db: SQLiteDatabase) {}
