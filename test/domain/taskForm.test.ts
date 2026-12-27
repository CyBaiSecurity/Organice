import assert from 'node:assert/strict';
import test from 'node:test';

import { NO_REPEAT, readChangedTask, readNewTask, storedDayFor, type FormPick } from '../../src/domain/taskForm.ts';
import { atLocalMinutes } from '../../src/domain/time.ts';

const now = new Date(2026, 11, 28, 14, 0); // A Monday.
const today = '2026-12-28';
const add = (pick: FormPick, defaultDayKey: string | null = today) => readNewTask(pick, { now, lists: [{ id: 'home', name: 'Home' }], defaultDayKey });

const stored = (over: object = {}) => ({
  id: 't', title: 'Gym', status: 'open' as const, all_day: 1, due_at: today, repeat_kind: 'none', repeat_days: null,
  repeat_month_day: null, completed_at: null, list_id: 'inbox', ...over,
});
const at = (day: Date, minute: number) => atLocalMinutes(day, minute).toISOString();

test('a plain line goes to today, or to the day open in the calendar', () => {
  assert.deepEqual(add({ text: 'Buy milk' }), { title: 'Buy milk', dayKey: today, minute: null, repeat: NO_REPEAT, listId: null });
  assert.equal(add({ text: 'Buy milk' }, '2027-01-05').dayKey, '2027-01-05');
});

test('the typed day wins over the calendar, and a button wins over both', () => {
  assert.equal(add({ text: 'Buy milk bukas' }, '2027-01-05').dayKey, '2026-12-29');
  const picked = add({ text: 'Buy milk bukas 5pm', dayKey: today });
  assert.equal(picked.dayKey, today);
  assert.equal(picked.minute, 17 * 60);
  assert.equal(picked.title, 'Buy milk bukas', 'refused words stay in the title');
});

test('a chosen time keeps every minute and wins over the typed one', () => {
  assert.equal(add({ text: 'Call', minute: 15 * 60 + 47 }).minute, 947);
  assert.equal(add({ text: 'Call 5pm', minute: 947 }).minute, 947);
  assert.equal(add({ text: 'Call', dayKey: null, minute: 947 }).dayKey, today, 'a time needs a day');
});

test('a time that has passed moves to tomorrow only when no day was chosen', () => {
  assert.equal(add({ text: 'Call', minute: 9 * 60 }).dayKey, '2026-12-29');
  assert.equal(add({ text: 'Call', minute: 9 * 60, dayKey: today }).dayKey, today);
  assert.equal(add({ text: 'Call today', minute: 9 * 60 }).dayKey, today);
  assert.equal(add({ text: 'Call', minute: 9 * 60 }, '2027-01-05').dayKey, '2027-01-05');
});

test('the every day button and typed repeats both work', () => {
  assert.deepEqual(add({ text: 'Vitamins', repeat: { kind: 'daily', days: null } }).repeat, { kind: 'daily', days: null });
  assert.deepEqual(add({ text: 'Gym every mon and wed' }).repeat, { kind: 'weekly', days: '1,3' });
});

test('changing only the title does not move a task', () => {
  const task = stored({ due_at: at(new Date(2026, 11, 30), 600), all_day: 0 });
  const read = readChangedTask({ text: ' Gym class ' }, task, now);
  assert.equal(read.title, 'Gym class');
  assert.equal(read.moved, false);
  assert.equal(read.minute, 600);
});

test('a task left from yesterday opens as today and can lose its day', () => {
  const task = stored({ due_at: '2026-12-27' });
  assert.equal(readChangedTask({ text: 'Gym' }, task, now).dayKey, today);
  const none = readChangedTask({ text: 'Gym', dayKey: null, minute: null, repeat: NO_REPEAT }, task, now);
  assert.deepEqual([none.dayKey, none.minute, none.moved], [null, null, true]);
});

test('a time given to a task without a day puts it on today', () => {
  const read = readChangedTask({ text: 'Gym', minute: 600 }, stored({ due_at: null }), now);
  assert.deepEqual([read.dayKey, read.minute], [today, 600]);
});

test('a weekly task from last week keeps its weekday when only the time changes', () => {
  const task = stored({ due_at: '2026-12-25', repeat_kind: 'weekly', repeat_days: '5' });
  const read = readChangedTask({ text: 'Gym', minute: 600 }, task, now);
  assert.equal(storedDayFor(read, task, today), '2026-12-25');
  const moved = readChangedTask({ text: 'Gym', dayKey: '2026-12-31', repeat: NO_REPEAT }, task, now);
  assert.equal(storedDayFor(moved, task, today), '2026-12-31');
});
