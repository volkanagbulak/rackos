// Whole-database snapshot as plain JSON. No React Native imports, so it can be tested in Node.
import type { SQLiteDatabase } from 'expo-sqlite';

export type Tables = Record<string, Record<string, unknown>[]>;

export async function exportDb(db: SQLiteDatabase): Promise<Tables> {
  const names = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  const out: Tables = {};
  for (const { name } of names) out[name] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM "${name}"`);
  return out;
}

/** Replaces every table's rows with the snapshot's. Columns the snapshot lacks get their defaults. */
export async function importDb(db: SQLiteDatabase, tables: Tables) {
  const names = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    await db.withTransactionAsync(async () => {
      for (const { name } of names) {
        await db.runAsync(`DELETE FROM "${name}"`);
        const rows = tables[name];
        if (!rows?.length) continue;
        const cols = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info("${name}")`)).map((c) => c.name));
        for (const row of rows) {
          const keys = Object.keys(row).filter((k) => cols.has(k));
          if (!keys.length) continue;
          await db.runAsync(
            `INSERT INTO "${name}" (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
            keys.map((k) => row[k] as string | number | null),
          );
        }
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
}

/** FNV-1a; only used to tell whether anything changed since the last upload. */
export function hashOf(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16) + ':' + s.length;
}

