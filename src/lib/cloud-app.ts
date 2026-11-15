// RACK//OS specifics for the cloud backup.
//
// Covers are handled like Rafım does it:
// - internet covers (cover_source set): only the address goes into the backup; after a restore
//   the image is downloaded again from there (or found again by ISBN if the address stopped working)
// - your own photos (cover_source null): shrunk to 600 px / JPEG 72% and stored in Firestore at
//   users/{uid}/covers/{file name}, since Cloud Storage is not on the free plan.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { SQLiteDatabase } from 'expo-sqlite';
import { doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';

import { coversDir, saveRemoteCover } from './covers';
import { lookupIsbn } from './isbn';

export const APP_ID = 'rack';
export const APP_NAME = 'RACK//OS';

const MAX_DOC = 900_000;
const RELOOKUP = 'cloud.rack.relookup';
const baseName = (uri: string) => decodeURIComponent(uri.split('?')[0].split('/').pop() ?? '');
const isFile = (u: string | null) => !!u && u.startsWith('file:');
const isWeb = (u: string | null) => !!u && /^https?:\/\//i.test(u);

export async function summarize(db: SQLiteDatabase) {
  const r = await db.getFirstAsync<{ b: number; s: number; p: number; q: number }>(
    `SELECT (SELECT COUNT(*) FROM books) AS b, (SELECT COUNT(*) FROM shelves) AS s,
            (SELECT COUNT(*) FROM books WHERE cover_uri LIKE 'file:%' AND cover_source IS NULL) AS p,
            (SELECT COUNT(*) FROM quotes) AS q`,
  );
  const b = r?.b ?? 0;
  return { empty: b === 0, text: `${b} kitap · ${r?.s ?? 0} raf · ${r?.p ?? 0} fotoğraf · ${r?.q ?? 0} alıntı`, big: `${b} KİTAP` };
}

type CoverRow = { id: number; isbn: string | null; cover_uri: string | null; cover_source: string | null };

/** Uploads your own cover photos that are not in the cloud yet (remembered per account). */
export async function extraUpload(db: SQLiteDatabase, uid: string) {
  const fs = getFirestore();
  const key = `cloud.rack.covers.${uid}`;
  const done = new Set<string>(JSON.parse((await AsyncStorage.getItem(key)) ?? '[]'));
  const rows = await db.getAllAsync<{ cover_uri: string }>("SELECT DISTINCT cover_uri FROM books WHERE cover_uri LIKE 'file:%' AND cover_source IS NULL");
  for (const { cover_uri: uri } of rows) {
    const name = baseName(uri);
    if (!name || done.has(name)) continue;
    try {
      if (!new File(uri).exists) continue;
      const img = await ImageManipulator.manipulate(uri).resize({ width: 600 }).renderAsync();
      const out = await img.saveAsync({ base64: true, compress: 0.72, format: SaveFormat.JPEG });
      if (!out.base64 || out.base64.length > MAX_DOC) continue;
      await setDoc(doc(fs, 'users', uid, 'covers', name), { d: out.base64 });
      done.add(name);
      await AsyncStorage.setItem(key, JSON.stringify([...done]));
    } catch {
      // tried again with the next backup
    }
  }
}

/**
 * Right after a restore (fast part, awaited):
 * - covers whose file is on this phone: point at it
 * - internet covers: show them from their address for now; localizeCovers downloads them later
 * - your own photos: fetch from Firestore
 * - anything else with an ISBN: queued for localizeCovers to find again
 */
export async function extraRestore(db: SQLiteDatabase, uid: string) {
  const fs = getFirestore();
  const dir = coversDir();
  const relookup: number[] = [];
  const rows = await db.getAllAsync<CoverRow>('SELECT id, isbn, cover_uri, cover_source FROM books WHERE cover_uri IS NOT NULL');
  for (const b of rows) {
    if (!isFile(b.cover_uri)) continue;
    const target = new File(dir, baseName(b.cover_uri!));
    try {
      if (target.exists) {
        if (target.uri !== b.cover_uri) await db.runAsync('UPDATE books SET cover_uri = ? WHERE id = ?', target.uri, b.id);
        continue;
      }
      if (isWeb(b.cover_source)) {
        await db.runAsync('UPDATE books SET cover_uri = cover_source WHERE id = ?', b.id);
        continue;
      }
      const snap = await getDoc(doc(fs, 'users', uid, 'covers', baseName(b.cover_uri!)));
      if (snap.exists()) {
        target.create();
        await target.write((snap.data() as { d: string }).d, { encoding: 'base64' });
        await db.runAsync('UPDATE books SET cover_uri = ? WHERE id = ?', target.uri, b.id);
        continue;
      }
      await db.runAsync('UPDATE books SET cover_uri = NULL WHERE id = ?', b.id);
      if (b.isbn) relookup.push(b.id);
    } catch {
      await db.runAsync('UPDATE books SET cover_uri = NULL WHERE id = ?', b.id);
      if (b.isbn) relookup.push(b.id);
    }
  }
  await AsyncStorage.setItem(RELOOKUP, JSON.stringify(relookup));
  // photos we just wrote are in the cloud already
  const own = await db.getAllAsync<{ cover_uri: string }>("SELECT cover_uri FROM books WHERE cover_uri LIKE 'file:%' AND cover_source IS NULL");
  await AsyncStorage.setItem(`cloud.rack.covers.${uid}`, JSON.stringify(own.map((r) => baseName(r.cover_uri))));
}

export async function afterRestore(db: SQLiteDatabase) {
  localizeCovers(db);
}

let localizing = false;

/**
 * Slow part, in the background; also runs at every app start, so it resumes if interrupted.
 * Downloads internet covers that are still shown from their address, and finds covers again
 * by ISBN for books queued by extraRestore.
 */
export async function localizeCovers(db: SQLiteDatabase) {
  if (localizing) return;
  localizing = true;
  try {
    const remote = await db.getAllAsync<CoverRow>("SELECT id, isbn, cover_uri, cover_source FROM books WHERE cover_uri LIKE 'http%'");
    for (const b of remote) {
      const local = await saveRemoteCover(b.cover_uri!);
      if (isFile(local)) await db.runAsync('UPDATE books SET cover_uri = ?, cover_source = COALESCE(cover_source, ?) WHERE id = ?', local, b.cover_uri, b.id);
    }
    const queue: number[] = JSON.parse((await AsyncStorage.getItem(RELOOKUP)) ?? '[]');
    while (queue.length) {
      const id = queue[0];
      const b = await db.getFirstAsync<CoverRow>('SELECT id, isbn, cover_uri, cover_source FROM books WHERE id = ?', id);
      if (b?.isbn && !b.cover_uri) {
        const r = await lookupIsbn(b.isbn).catch(() => null);
        if (r?.coverUrl) {
          const local = await saveRemoteCover(r.coverUrl);
          await db.runAsync('UPDATE books SET cover_uri = ?, cover_source = ? WHERE id = ?', local, r.coverUrl, id);
        }
      }
      queue.shift();
      await AsyncStorage.setItem(RELOOKUP, JSON.stringify(queue));
    }
  } catch {
    // offline; next app start continues
  } finally {
    localizing = false;
  }
}
