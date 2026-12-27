import { reloadAppAsync } from 'expo';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { backupDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { readBackup, type BackupSummary } from '@/db/backup';
import { localDateKey } from '@/domain/time';
import { shareFileAt } from '@/services/shareFile';

const PICKED = 'organice-restore.db';

function cacheFolder(): string {
  return decodeURIComponent(Paths.cache.uri.replace(/^file:\/\//, ''));
}

function cleared(name: string): File {
  for (const part of ['', '-wal', '-shm', '-journal']) {
    const file = new File(Paths.cache, name + part);
    if (file.exists) file.delete();
  }
  return new File(Paths.cache, name);
}

/** Copies everything to one file and opens the share sheet. */
export async function saveBackup(db: SQLiteDatabase): Promise<void> {
  const name = `organice-backup-${localDateKey(new Date())}.db`;
  const file = cleared(name);
  const copy = await openDatabaseAsync(name, { useNewConnection: true }, cacheFolder());
  try {
    await backupDatabaseAsync({ sourceDatabase: db, destDatabase: copy });
    // Everything goes into the one file that is shared.
    await copy.execAsync('PRAGMA journal_mode = DELETE');
  } finally {
    await copy.closeAsync();
  }
  // The copy stays in the cache. The app that receives it may still be reading it now.
  await shareFileAt(file.uri, 'application/octet-stream');
}

/** Lets the person choose a file and looks into it. Nothing is replaced yet. Null when they went back. */
export async function chooseBackup(): Promise<BackupSummary | null> {
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  const asset = picked.canceled ? undefined : picked.assets?.[0];
  if (!asset) return null;
  const file = cleared(PICKED);
  const source = new File(asset.uri);
  await source.copy(file);
  source.delete();
  const copy = await openDatabaseAsync(PICKED, { useNewConnection: true }, cacheFolder());
  try {
    const found = await readBackup(copy);
    if (found === 'newer') throw new Error('This backup is from a newer Organice. Update Organice first.');
    if (!found) throw new Error('This file is not an Organice backup.');
    return found;
  } finally {
    await copy.closeAsync();
  }
}

/** Replaces everything with the chosen backup and starts the app again. */
export async function putBackupBack(db: SQLiteDatabase): Promise<void> {
  const copy = await openDatabaseAsync(PICKED, { useNewConnection: true }, cacheFolder());
  try {
    await backupDatabaseAsync({ sourceDatabase: copy, destDatabase: db });
  } finally {
    await copy.closeAsync();
  }
  cleared(PICKED);
  await reloadAppAsync('Backup restored');
}
