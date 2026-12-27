import type { SQLiteDatabase } from 'expo-sqlite';

import { DATABASE_VERSION, migrate } from './migrate.ts';

export type BackupSummary = { tasks: number; ideas: number; lists: number };

const NEEDED = ['task', 'list', 'idea', 'settings'];

/**
 * Looks into a file that somebody chose, before anything is replaced. A backup from an earlier
 * version is brought up to date in the copy. Returns null when it is not an Organice backup.
 */
export async function readBackup(db: SQLiteDatabase): Promise<BackupSummary | 'newer' | null> {
  let version: number;
  try {
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
    const names = new Set(tables.map((table) => table.name));
    if (!NEEDED.every((name) => names.has(name))) return null;
    version = Number((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0);
  } catch {
    // SQLite refuses a photo or a text file with its first question.
    return null;
  }
  if (version < 1) return null;
  if (version > DATABASE_VERSION) return 'newer';
  await migrate(db);
  const count = async (sql: string) => Number((await db.getFirstAsync<{ n: number }>(sql))?.n ?? 0);
  return {
    tasks: await count("SELECT COUNT(*) AS n FROM task WHERE status = 'open'"),
    ideas: await count('SELECT COUNT(*) AS n FROM idea'),
    lists: await count('SELECT COUNT(*) AS n FROM list WHERE is_inbox = 0'),
  };
}
