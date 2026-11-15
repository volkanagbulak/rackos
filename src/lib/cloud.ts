// Cloud backup (Firebase Auth + Firestore). Shared by RACK//OS, LOOP//OS and MASS//OS;
// only cloud-app.ts differs per app.
//
// Firestore layout:
//   users/{uid}/apps/{app}/backups/{id}        meta (written last, acts as the commit marker)
//   users/{uid}/apps/{app}/backups/{id}/parts/{i}  JSON snapshot split into pieces (doc limit is 1 MiB)
// One "daily" backup per day (id = yyyy-mm-dd, overwritten during the day), last 7 kept,
// plus one "pre-restore" copy taken right before a restore.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  getAuth,
  initializeAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type Persistence,
  type User,
} from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, orderBy, query, setDoc, type Firestore } from 'firebase/firestore';
import { useSyncExternalStore } from 'react';

import { exportDb, hashOf, importDb, type Tables } from './snapshot';
import { APP_ID, afterRestore, extraRestore, extraUpload, summarize } from './cloud-app';

const firebaseConfig = {
  apiKey: 'AIzaSyBd0bBgcnvg3mYsFvzw7kfYlObaH5GOyXo',
  authDomain: 'os-yedek.firebaseapp.com',
  projectId: 'os-yedek',
  storageBucket: 'os-yedek.firebasestorage.app',
  messagingSenderId: '584596286394',
  appId: '1:584596286394:web:5a7804988c83e47bea0b83',
};

// getReactNativePersistence exists only in the react-native build of @firebase/auth, which Metro
// picks; the TypeScript types are the web ones, hence the cast.
const { getReactNativePersistence } = FirebaseAuth as unknown as { getReactNativePersistence: (s: typeof AsyncStorage) => Persistence };

const fresh = getApps().length === 0;
const app = fresh ? initializeApp(firebaseConfig) : getApp();
// Keeps the session on disk, so you sign in once per app.
export const auth: Auth = fresh ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }) : getAuth(app);
export const fs: Firestore = getFirestore(app);

const KEEP_DAILY = 7;
const PART = 700_000;
const TIMEOUT = 45_000;

// ---------- status store ----------

export type CloudStatus = {
  user: User | null;
  ready: boolean;
  busy: boolean;
  pending: boolean;
  lastAt: string | null;
  lastHash: string | null;
  error: string | null;
  auto: boolean;
  wifiOnly: boolean;
};

let status: CloudStatus = { user: null, ready: false, busy: false, pending: false, lastAt: null, lastHash: null, error: null, auto: true, wifiOnly: false };
const listeners = new Set<() => void>();
function set(p: Partial<CloudStatus>) {
  status = { ...status, ...p };
  listeners.forEach((l) => l());
}
export function useCloud(): CloudStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

const K = { lastAt: `cloud.${APP_ID}.lastAt`, lastHash: `cloud.${APP_ID}.lastHash`, auto: 'cloud.auto', wifi: 'cloud.wifiOnly', offer: `cloud.${APP_ID}.offerDone` };

let started = false;
/** Call once at startup. */
export async function startCloud() {
  if (started) return;
  started = true;
  const [lastAt, lastHash, autoV, wifiV] = await Promise.all([K.lastAt, K.lastHash, K.auto, K.wifi].map((k) => AsyncStorage.getItem(k)));
  set({ lastAt, lastHash, auto: autoV !== '0', wifiOnly: wifiV === '1' });
  onAuthStateChanged(auth, (user) => set({ user, ready: true }));
}

export async function setAuto(on: boolean) {
  await AsyncStorage.setItem(K.auto, on ? '1' : '0');
  set({ auto: on });
}
export async function setWifiOnly(on: boolean) {
  await AsyncStorage.setItem(K.wifi, on ? '1' : '0');
  set({ wifiOnly: on });
}

// ---------- auth ----------

const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
  'auth/wrong-password': 'E-posta ya da şifre hatalı.',
  'auth/user-not-found': 'Bu e-postayla hesap yok. HESAP OLUŞTUR de.',
  'auth/email-already-in-use': 'Bu e-postayla zaten hesap var. GİRİŞ YAP de.',
  'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
  'auth/invalid-email': 'E-posta adresi geçersiz.',
  'auth/missing-password': 'Şifreyi yaz.',
  'auth/network-request-failed': 'İnternet bağlantısı yok.',
  'auth/too-many-requests': 'Çok fazla deneme. Biraz bekleyip tekrar dene.',
};
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  return AUTH_ERRORS[code] ?? `Bir hata oldu (${code || 'bilinmiyor'}).`;
}
export const signIn = (email: string, pass: string) => signInWithEmailAndPassword(auth, email.trim(), pass);
export const signUp = (email: string, pass: string) => createUserWithEmailAndPassword(auth, email.trim(), pass);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email.trim());
export async function logOut() {
  await signOut(auth);
  await AsyncStorage.multiRemove([K.lastAt, K.lastHash]);
  set({ lastAt: null, lastHash: null, pending: false, error: null });
}

// ---------- snapshot ----------

export { exportDb, hashOf, importDb, type Tables } from './snapshot';

const pad = (n: number) => String(n).padStart(2, '0');
const dayId = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function withTimeout<T>(p: Promise<T>, ms = TIMEOUT): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

const backupsCol = (uid: string) => collection(fs, 'users', uid, 'apps', APP_ID, 'backups');

export type BackupMeta = { id: string; at: string; kind: 'daily' | 'pre-restore'; summary: string; big: string; size: number; parts: number; hash: string };

async function writeSnapshot(uid: string, meta: Omit<BackupMeta, 'parts' | 'size'>, json: string) {
  const ref = doc(backupsCol(uid), meta.id);
  const old = await getDoc(ref);
  const oldParts = old.exists() ? ((old.data() as BackupMeta).parts ?? 0) : 0;
  const parts = Math.max(1, Math.ceil(json.length / PART));
  for (let i = 0; i < parts; i++) await setDoc(doc(ref, 'parts', String(i)), { d: json.slice(i * PART, (i + 1) * PART) });
  for (let i = parts; i < oldParts; i++) await deleteDoc(doc(ref, 'parts', String(i)));
  await setDoc(ref, { ...meta, parts, size: json.length });
}

async function deleteSnapshot(uid: string, m: BackupMeta) {
  const ref = doc(backupsCol(uid), m.id);
  await deleteDoc(ref);
  for (let i = 0; i < (m.parts ?? 0); i++) await deleteDoc(doc(ref, 'parts', String(i)));
}

async function readSnapshot(uid: string, id: string): Promise<{ meta: BackupMeta; tables: Tables }> {
  const ref = doc(backupsCol(uid), id);
  const m = await getDoc(ref);
  if (!m.exists()) throw new Error('Yedek bulunamadı');
  const meta = m.data() as BackupMeta;
  let json = '';
  for (let i = 0; i < meta.parts; i++) {
    const p = await getDoc(doc(ref, 'parts', String(i)));
    json += (p.data() as { d: string }).d;
  }
  return { meta, tables: (JSON.parse(json) as { tables: Tables }).tables };
}

export async function listBackups(): Promise<BackupMeta[]> {
  const u = auth.currentUser;
  if (!u) return [];
  const snap = await withTimeout(getDocs(query(backupsCol(u.uid), orderBy('at', 'desc'))));
  return snap.docs.map((d) => d.data() as BackupMeta);
}

export async function latestBackup(): Promise<BackupMeta | null> {
  const u = auth.currentUser;
  if (!u) return null;
  // filtered here instead of with where(): kind + at would need a composite index
  const snap = await withTimeout(getDocs(query(backupsCol(u.uid), orderBy('at', 'desc'), limit(5))));
  return snap.docs.map((d) => d.data() as BackupMeta).find((b) => b.kind === 'daily') ?? null;
}

async function prune(uid: string) {
  const all = await listBackups();
  const daily = all.filter((b) => b.kind === 'daily');
  const pre = all.filter((b) => b.kind === 'pre-restore');
  for (const b of [...daily.slice(KEEP_DAILY), ...pre.slice(1)]) await deleteSnapshot(uid, b);
}

async function snapshotJson(db: SQLiteDatabase) {
  const tables = await exportDb(db);
  const body = JSON.stringify(tables);
  return { json: JSON.stringify({ v: 1, app: APP_ID, tables }), hash: hashOf(body) };
}

/** Recomputes "pending" by comparing the local data with the last upload. */
export async function checkPending(db: SQLiteDatabase) {
  if (!status.user) return;
  const { hash } = await snapshotJson(db);
  set({ pending: hash !== status.lastHash });
}

async function upload(db: SQLiteDatabase, kind: BackupMeta['kind']) {
  const u = auth.currentUser;
  if (!u) throw new Error('Giriş yapılmamış');
  const { json, hash } = await snapshotJson(db);
  const s = await summarize(db);
  const at = new Date().toISOString();
  const id = kind === 'daily' ? dayId() : `pre-${Date.now()}`;
  await withTimeout(writeSnapshot(u.uid, { id, at, kind, summary: s.text, big: s.big, hash }, json), TIMEOUT * 2);
  // extras (RACK's own photos) are resumable; a slow or failed one must not fail the backup itself
  await withTimeout(extraUpload(db, u.uid), TIMEOUT * 4).catch(() => {});
  return { at, hash };
}

let running: Promise<void> | null = null;

/** Uploads now (ŞİMDİ YEDEKLE). Throws on failure. */
export async function backupNow(db: SQLiteDatabase) {
  if (running) return running;
  running = (async () => {
    set({ busy: true, error: null });
    try {
      const { at, hash } = await upload(db, 'daily');
      await AsyncStorage.multiSet([
        [K.lastAt, at],
        [K.lastHash, hash],
      ]);
      set({ lastAt: at, lastHash: hash, pending: false });
      const u = auth.currentUser;
      if (u) prune(u.uid).catch(() => {});
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), pending: true });
      throw e;
    } finally {
      set({ busy: false });
      running = null;
    }
  })();
  return running;
}

/** Automatic path: app start and app going to background. Never throws. */
export async function maybeBackup(db: SQLiteDatabase) {
  try {
    if (!status.user || !status.auto) return;
    const { hash } = await snapshotJson(db);
    if (hash === status.lastHash) return set({ pending: false });
    set({ pending: true });
    const net = await Network.getNetworkStateAsync();
    if (net.isConnected === false || net.isInternetReachable === false) return;
    if (status.wifiOnly && net.type !== Network.NetworkStateType.WIFI) return;
    await backupNow(db);
  } catch {
    // status.error is set by backupNow; the chip shows it
  }
}

/** Replaces local data with a backup. Takes a safety copy of the current data first. */
export async function restore(db: SQLiteDatabase, id: string) {
  const u = auth.currentUser;
  if (!u) throw new Error('Giriş yapılmamış');
  set({ busy: true, error: null });
  try {
    const s = await summarize(db);
    if (!s.empty) await upload(db, 'pre-restore');
    const { tables } = await withTimeout(readSnapshot(u.uid, id), TIMEOUT * 2);
    await importDb(db, tables);
    await withTimeout(extraRestore(db, u.uid), TIMEOUT * 4).catch(() => {});
    await afterRestore(db);
    const { hash } = await snapshotJson(db);
    await AsyncStorage.setItem(K.lastHash, hash);
    await AsyncStorage.setItem(K.offer, '1');
    set({ lastHash: hash, pending: false });
    prune(u.uid).catch(() => {});
  } finally {
    set({ busy: false });
  }
}

export const offerDone = async () => (await AsyncStorage.getItem(K.offer)) === '1';
export const markOfferDone = () => AsyncStorage.setItem(K.offer, '1');

/** "16.11 · 00:04" */
export function fmtAt(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
