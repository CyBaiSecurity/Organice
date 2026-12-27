import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { readBackup } from '../../src/db/backup.ts';
import { createIdea, createList, createTask, getLists, migrate } from '../../src/db/index.ts';
import { DATABASE_VERSION } from '../../src/db/migrate.ts';

function open() {
  const raw = new DatabaseSync(':memory:');
  const db = {
    async execAsync(sql: string) { raw.exec(sql); },
    async runAsync(sql: string, ...params: unknown[]) {
      const result = raw.prepare(sql).run(...(params as never[]));
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async getAllAsync(sql: string, ...params: unknown[]) { return raw.prepare(sql).all(...(params as never[])); },
    async getFirstAsync(sql: string, ...params: unknown[]) { return raw.prepare(sql).get(...(params as never[])) ?? null; },
    async withTransactionAsync(work: () => Promise<void>) {
      raw.exec('BEGIN');
      try { await work(); raw.exec('COMMIT'); } catch (error) { raw.exec('ROLLBACK'); throw error; }
    },
  } as never;
  return { raw, db };
}

test('a backup says what is in it', async () => {
  const { db } = open();
  await migrate(db);
  const inbox = (await getLists(db))[0].id;
  await createTask(db, { list_id: inbox, title: 'Pay rent' });
  await createTask(db, { list_id: inbox, title: 'Buy milk' });
  await createList(db, { name: 'Home', accent: 'ink' });
  await createIdea(db, { title: 'Learn guitar' });
  assert.deepEqual(await readBackup(db), { tasks: 2, ideas: 1, lists: 1 });
});

test('a backup from the old app is brought up to date', async () => {
  const { raw, db } = open();
  await migrate(db);
  raw.exec('ALTER TABLE focus_session DROP COLUMN paused_at');
  raw.exec('ALTER TABLE focus_session DROP COLUMN paused_seconds');
  raw.exec('ALTER TABLE settings DROP COLUMN show_phone_calendar');
  raw.exec('PRAGMA user_version = 4');
  assert.deepEqual(await readBackup(db), { tasks: 0, ideas: 0, lists: 0 });
  assert.equal(raw.prepare('PRAGMA user_version').get()?.user_version, DATABASE_VERSION);
  assert.ok(raw.prepare('PRAGMA table_info(settings)').all().some((column) => column.name === 'show_phone_calendar'));
});

test('other files and newer backups are refused', async () => {
  const other = open();
  other.raw.exec('CREATE TABLE photo (id TEXT)');
  assert.equal(await readBackup(other.db), null);
  assert.equal(await readBackup(open().db), null);
  const broken = { getAllAsync: async () => { throw new Error('file is not a database'); } } as never;
  assert.equal(await readBackup(broken), null);
  const newer = open();
  await migrate(newer.db);
  newer.raw.exec(`PRAGMA user_version = ${DATABASE_VERSION + 1}`);
  assert.equal(await readBackup(newer.db), 'newer');
});
