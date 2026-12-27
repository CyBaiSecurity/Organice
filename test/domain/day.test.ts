import assert from 'node:assert/strict';
import test from 'node:test';

import { dueAfterUndo, dueFor, itemsForDay, markedDays, openDayKey, showsOn, type DayTask, type DoneRound } from '../../src/domain/day.ts';

const today = '2026-12-28'; // a Monday
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
let count = 0;
const task = (extra: Partial<DayTask> = {}): DayTask => ({
  id: `t${(count += 1)}`, title: 'Task', status: 'open', all_day: 1, due_at: today,
  repeat_kind: 'none', repeat_days: null, repeat_month_day: null, completed_at: null, ...extra,
});
const items = (open: DayTask[], dayKey = today, completed: DayTask[] = [], rounds: DoneRound[] = []) =>
  itemsForDay({ open, completed, rounds, dayKey, todayKey: today });

test('an unfinished task moves along with today and leaves its old day', () => {
  const old = task({ due_at: at(25, 17), all_day: 0 });
  assert.equal(openDayKey(old, today), today);
  assert.equal(items([old]).length, 1);
  assert.equal(items([old])[0].minute, 17 * 60);
  assert.equal(items([old], '2026-12-25').length, 0);
  assert.equal(items([old], '2026-12-29').length, 0);
});

test('a task without a day is on no day', () => {
  assert.equal(items([task({ due_at: null })]).length, 0);
});

test('times come first in clock order, then any time, then what is done', () => {
  const list = items(
    [task({ title: 'any' }), task({ title: 'late', all_day: 0, due_at: at(28, 18) }), task({ title: 'early', all_day: 0, due_at: at(28, 9) })],
    today,
    [task({ title: 'done', status: 'completed', all_day: 0, due_at: at(28, 7), completed_at: at(28, 8) })],
  );
  assert.deepEqual(list.map((item) => item.title), ['early', 'late', 'any', 'done']);
});

test('later rounds of a repeating task show, but only the current one can be ticked', () => {
  const daily = task({ repeat_kind: 'daily' });
  assert.equal(items([daily])[0].canToggle, true);
  assert.equal(items([daily], '2026-12-31')[0].canToggle, false);
  assert.equal(items([daily], '2026-12-27').length, 0);
  const weekly = task({ repeat_kind: 'weekly', repeat_days: '1,3' });
  assert.equal(showsOn(weekly, '2026-12-30', today), true);
  assert.equal(showsOn(weekly, '2026-12-31', today), false);
  const monthly = task({ repeat_kind: 'monthly', repeat_month_day: 31, due_at: '2026-12-31' });
  assert.equal(showsOn(monthly, '2027-02-28', today), true);
  assert.equal(showsOn(monthly, '2027-02-27', today), false);
});

test('a finished task stays on the day it was finished, or on its own day when done early', () => {
  const late = task({ status: 'completed', due_at: '2026-12-20', completed_at: at(28, 9) });
  assert.equal(items([], today, [late]).length, 1);
  assert.equal(items([], '2026-12-20', [late]).length, 0);
  const early = task({ status: 'completed', due_at: '2026-12-30', completed_at: at(28, 9) });
  assert.equal(items([], today, [early]).length, 0);
  assert.equal(items([], '2026-12-30', [early])[0].done, true);
});

test('a finished round shows once as done, and old ones are only for looking', () => {
  const rounds: DoneRound[] = [
    { id: 'r2', task_id: 'x', title: 'Water', occurrence_due_at: today, completed_at: at(28, 9) },
    { id: 'r1', task_id: 'x', title: 'Water', occurrence_due_at: at(28, 7), completed_at: at(28, 8) },
    { id: 'r0', task_id: 'x', title: 'Water', occurrence_due_at: '2026-12-27', completed_at: at(27, 8) },
  ];
  assert.deepEqual(items([], today, [], rounds).map((item) => [item.roundId, item.done, item.canToggle]), [['r2', true, true]]);
  assert.deepEqual(items([], '2026-12-27', [], rounds).map((item) => [item.roundId, item.canToggle]), [['r0', false]]);
});

test('dots mark days with tasks, but not for something that is there every day', () => {
  const days = ['2026-12-28', '2026-12-29', '2026-12-30'];
  const marked = markedDays([task({ repeat_kind: 'daily' }), task({ due_at: '2026-12-29' }), task({ due_at: null })], days, today);
  assert.deepEqual([...marked], ['2026-12-29']);
});

test('a day and a time become the stored form', () => {
  assert.deepEqual(dueFor('2026-12-29', null), { due_at: '2026-12-29', all_day: 1 });
  assert.deepEqual(dueFor('2026-12-28', 947), { due_at: at(28, 15, 47), all_day: 0 });
  assert.deepEqual(dueFor(null, null), { due_at: null, all_day: 0 });
});

test('undoing a round keeps a time that was changed since', () => {
  assert.equal(dueAfterUndo({ due_at: at(29, 20), all_day: 0 }, '2026-12-28'), at(28, 20));
  assert.equal(dueAfterUndo({ due_at: '2026-12-29', all_day: 1 }, at(28, 20)), '2026-12-28');
});
