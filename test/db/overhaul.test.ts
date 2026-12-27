import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import {
  addBlockToDay, addRoutineBlock, changeBlockOnDay, completeTask, createHabit, createIdea, createList, createTask, deleteListKeepingTasks,
  finishSession, getLists, getRoutineConfig, getSettings, getTask, insertSession, lastClosedSession, listDoneSince, listHabits, listIdeas,
  listRoutineBlocks, listTasks, markIdeaUsed, migrate, openRoutine, pauseSession, resumeSession, runningSession, setCheckin, undoRound, updateSettings,
} from '../../src/db/index.ts';
import { localDateKey } from '../../src/domain/time.ts';

async function ready() {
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
  await migrate(db);
  const inbox = (await getLists(db))[0].id;
  return { raw, db, inbox };
}

function asVersion4(raw: DatabaseSync) {
  raw.exec('ALTER TABLE focus_session DROP COLUMN paused_at');
  raw.exec('ALTER TABLE focus_session DROP COLUMN paused_seconds');
  raw.exec('ALTER TABLE settings DROP COLUMN show_phone_calendar');
  raw.exec('PRAGMA user_version = 4');
}

test('the update turns habits into repeating tasks and keeps the habits and their history', async () => {
  const { raw, db, inbox } = await ready();
  const old = await createTask(db, { list_id: inbox, title: 'Old task' });
  const water = await createHabit(db, { name: 'Drink water', kind: 'count', goal: 8, unit: 'glasses', weekdays: '1,2,3,4,5,6,7', reminder_minute: 480 });
  const gym = await createHabit(db, { name: 'Gym', kind: 'boolean', weekdays: '1,3,5' });
  await createHabit(db, { name: 'Gone', kind: 'boolean', weekdays: '1', archived: 1 });
  await setCheckin(db, water.id, localDateKey(new Date()), 8);
  raw.exec("INSERT INTO calendar_cache VALUES ('e', 'c', 'Party', '2026-01-01', '2026-01-02', 0, '2026-01-01')");
  asVersion4(raw);
  await migrate(db);
  await migrate(db);
  // The two habits were made in the same moment, so their order is not fixed.
  const tasks = (await listTasks(db)).sort((left, right) => left.repeat_kind.localeCompare(right.repeat_kind));
  assert.deepEqual(tasks.map((task) => [task.title, task.repeat_kind, task.repeat_days]), [
    ['Drink water (8 glasses)', 'daily', null], ['Old task', 'none', null], ['Gym', 'weekly', '1,3,5'],
  ]);
  assert.ok(new Date(tasks[0].due_at ?? '') > new Date(), 'checked in today, so it starts tomorrow');
  assert.equal(new Date(tasks[0].due_at ?? '').getHours(), 8);
  assert.ok([1, 3, 5].includes(new Date(`${tasks[2].due_at}T12:00`).getDay()));
  assert.equal((await getTask(db, old.id))?.title, 'Old task');
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM habit').get()?.n, 3);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM habit_checkin').get()?.n, 1);
  assert.equal((await listHabits(db)).filter((habit) => habit.archived === 0 && habit.id === gym.id).length, 0);
  assert.equal((await getSettings(db)).show_phone_calendar, 1);
});

test('a new install starts with reminders on time and no phone calendar', async () => {
  const { db } = await ready();
  const settings = await getSettings(db);
  assert.equal(settings.default_reminder_offset, 0);
  assert.equal(settings.show_phone_calendar, 0);
  assert.equal((await updateSettings(db, { show_phone_calendar: 1 })).show_phone_calendar, 1);
});

test('an every-day task left from before is not asked again on the day it is done', async () => {
  const { db, inbox } = await ready();
  const task = await createTask(db, { list_id: inbox, title: 'Walk', due_at: new Date(2026, 11, 25, 20).toISOString(), repeat_kind: 'daily' });
  const next = await completeTask(db, task.id, new Date(2026, 11, 28, 9).toISOString());
  assert.equal(next.due_at, new Date(2026, 11, 29, 20).toISOString());
});

test('a finished round can be taken back later, and the start moves with it', async () => {
  const { raw, db, inbox } = await ready();
  const task = await createTask(db, {
    list_id: inbox, title: 'Class', due_at: new Date(2026, 11, 28, 10).toISOString(), start_at: new Date(2026, 11, 28, 9).toISOString(), repeat_kind: 'daily',
  });
  await completeTask(db, task.id, new Date(2026, 11, 28, 11).toISOString());
  const done = await listDoneSince(db, new Date(2026, 11, 28).toISOString());
  assert.deepEqual(done.rounds.map((round) => round.title), ['Class']);
  const back = await undoRound(db, done.rounds[0].id);
  assert.equal(back.due_at, task.due_at);
  assert.equal(back.start_at, task.start_at);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM completion').get()?.n, 0);
  await assert.rejects(() => undoRound(db, done.rounds[0].id), /not found/);
});

test('finished tasks are found by the day they were done or by their own day', async () => {
  const { db, inbox } = await ready();
  const early = await createTask(db, { list_id: inbox, title: 'Early', due_at: '2027-03-01', all_day: 1 });
  const undated = await createTask(db, { list_id: inbox, title: 'Undated' });
  await completeTask(db, early.id, '2026-01-01T00:00:00.000Z');
  await completeTask(db, undated.id, '2027-02-02T00:00:00.000Z');
  assert.deepEqual((await listDoneSince(db, '2027-02-01T00:00:00.000Z')).tasks.map((task) => task.title), ['Early']);
});

test('deleting a list keeps its tasks and moves the default list', async () => {
  const { db, inbox } = await ready();
  const home = await createList(db, { name: 'Home', accent: 'ink' });
  const task = await createTask(db, { list_id: home.id, title: 'Fix the light' });
  await updateSettings(db, { default_list_id: home.id });
  await deleteListKeepingTasks(db, home.id);
  assert.equal((await getTask(db, task.id))?.list_id, inbox);
  assert.equal((await getSettings(db)).default_list_id, inbox);
  assert.equal((await getLists(db)).length, 1);
  await assert.rejects(() => deleteListKeepingTasks(db, inbox), /cannot be deleted/);
});

test('an idea that became a task is kept, marked as used', async () => {
  const { db, inbox } = await ready();
  const idea = await createIdea(db, { title: 'Garden' });
  const task = await createTask(db, { list_id: inbox, title: 'Garden' });
  await markIdeaUsed(db, idea.id, task.id);
  assert.deepEqual((await listIdeas(db)).map((row) => [row.status, row.task_id]), [['compiled', task.id]]);
});

test('a pause is stored, added up, and cleared at the end', async () => {
  const { db } = await ready();
  const session = await insertSession(db, { mode: 'countdown', phase: 'focus', planned_seconds: 600, sound: 'rain' });
  await pauseSession(db, session.id, '2026-12-28T01:00:00.000Z');
  await pauseSession(db, session.id, '2026-12-28T02:00:00.000Z');
  assert.equal((await runningSession(db))?.paused_at, '2026-12-28T01:00:00.000Z');
  await resumeSession(db, session.id, 30);
  await resumeSession(db, session.id, 30);
  const going = await runningSession(db);
  assert.deepEqual([going?.paused_at, going?.paused_seconds], [null, 30]);
  assert.equal((await insertSession(db, { mode: 'countdown', phase: 'focus', sound: 'rain' })).id, session.id, 'only one session runs at a time');
  await finishSession(db, session.id, '2026-12-28T03:00:00.000Z', 600);
  assert.equal(await runningSession(db), null);
  assert.equal((await lastClosedSession(db))?.id, session.id);
});

test('changing a shared routine block touches one day only', async () => {
  const { db } = await ready();
  await openRoutine(db);
  assert.equal((await getRoutineConfig(db)).initialized, true);
  assert.equal((await listRoutineBlocks(db)).length, 0);
  const shared = await addRoutineBlock(db, { pattern: 'mon_wed', weekdays: [1, 3], title: 'Class', startMinute: 480, endMinute: 540, role: 'school', remind: true });
  const read = async () => (await listRoutineBlocks(db)).map((row) => [row.title, row.weekdays, row.start_minute, row.end_minute, row.remind]).sort((left, right) => Number(left[2]) - Number(right[2]));
  await changeBlockOnDay(db, shared.id, 1, { title: 'Class', startMinute: 480 });
  assert.equal((await read()).length, 1, 'nothing changed, so nothing is split');
  await changeBlockOnDay(db, shared.id, 1, { title: 'Late class', startMinute: 600 });
  assert.deepEqual(await read(), [['Class', '3', 480, 540, 1], ['Late class', '1', 600, 660, 1]]);
  await changeBlockOnDay(db, shared.id, 3, null);
  assert.deepEqual(await read(), [['Late class', '1', 600, 660, 1]]);
  await addBlockToDay(db, 7, 'Rest', 1200);
  const rest = (await listRoutineBlocks(db)).find((row) => row.title === 'Rest');
  assert.deepEqual([rest?.pattern, rest?.weekdays, rest?.end_minute], ['sun', '7', null]);
  await changeBlockOnDay(db, String(rest?.id), 7, { title: 'Sleep', startMinute: 1380 });
  assert.equal((await listRoutineBlocks(db)).find((row) => row.id === rest?.id)?.title, 'Sleep');
});
