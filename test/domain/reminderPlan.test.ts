import assert from 'node:assert/strict';
import test from 'node:test';

import type { DayTask } from '../../src/domain/day.ts';
import { planReminders, readReminderId, reminderChanges, reminderId } from '../../src/domain/reminderPlan.ts';

const now = new Date(2026, 11, 28, 14, 50);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const task = (id: string, due: Date | null, extra: Partial<DayTask> = {}): DayTask => ({
  id, title: id, status: 'open', all_day: 0, due_at: due ? due.toISOString() : null,
  repeat_kind: 'none', repeat_days: null, repeat_month_day: null, completed_at: null, ...extra,
});
const plan = (tasks: DayTask[], offset: number | null = 0) => planReminders({ tasks, now, offset });

test('a task with a time gets one reminder, and one without a time gets none', () => {
  const list = plan([task('a', at(28, 18)), task('b', null), task('c', at(29, 0), { all_day: 1, due_at: '2026-12-29' })]);
  assert.deepEqual(list.map((item) => [item.identifier, item.at, item.body]), [['task:a:2026-12-28', at(28, 18).getTime(), 'It is time.']]);
  assert.deepEqual(plan([task('a', at(28, 18))], null), []);
});

test('an earlier reminder names the time, and falls back to the time itself when that moment has passed', () => {
  assert.deepEqual(plan([task('a', at(28, 18))], 15).map((item) => [item.at, item.body]), [[at(28, 17, 45).getTime(), 'At 6:00 PM']]);
  assert.deepEqual(plan([task('a', at(28, 15))], 15).map((item) => [item.at, item.body]), [[at(28, 15).getTime(), 'It is time.']]);
  assert.deepEqual(plan([task('a', at(28, 9))]), []);
});

test('an unfinished task is reminded again at its time today', () => {
  assert.equal(plan([task('a', at(26, 17))])[0].at, at(28, 17).getTime());
});

test('a repeating task is planned for a week, so it works while the app is closed', () => {
  const daily = plan([task('d', at(28, 8), { repeat_kind: 'daily' })]);
  assert.equal(daily.length, 7);
  assert.equal(daily[0].at, at(29, 8).getTime());
  const weekly = plan([task('w', at(28, 20), { repeat_kind: 'weekly', repeat_days: '1' })]);
  assert.deepEqual(weekly.slice(0, 2).map((item) => new Date(item.at).getDate()), [28, 4]);
});

test('the plan stays under the limit of the phone and keeps the nearest ones', () => {
  const list = plan(Array.from({ length: 90 }, (_, index) => task(`n${index}`, new Date(now.getTime() + (90 - index) * 3_600_000))));
  assert.equal(list.length, 40);
  assert.equal(list[0].taskId, 'n89');
});

test('only what changed is cancelled or scheduled', () => {
  const list = plan([task('same', at(28, 18)), task('moved', at(28, 19)), task('fresh', at(28, 20))]);
  const pending = [
    { identifier: 'task:same:2026-12-28', title: 'same', url: '/task/same', at: at(28, 18).getTime() },
    { identifier: 'task:moved:2026-12-28', title: 'moved', url: '/task/moved', at: at(28, 17).getTime() },
    { identifier: 'task:gone:2026-12-28', title: 'gone', url: '/task/gone', at: 1 },
    { identifier: 'old-random-id', title: 'same', url: '/task/same', at: 1 },
    { identifier: 'old-habit-id', title: 'Water', url: '/habit/1', at: null },
    { identifier: 'later:same', title: 'same', url: '/task/same', at: 1 },
    { identifier: 'later:gone', title: 'gone', url: '/task/gone', at: 1 },
    { identifier: 'routine:b:2026-12-28', title: 'Class', url: '/routine', at: 1 },
    { identifier: 'focus-deadline-1', title: 'Good work', url: '/focus', at: 1 },
  ];
  const changes = reminderChanges(list, pending, new Set(['same', 'moved', 'fresh']));
  assert.deepEqual(changes.cancel, ['task:moved:2026-12-28', 'task:gone:2026-12-28', 'old-random-id', 'old-habit-id', 'later:gone']);
  assert.deepEqual(changes.schedule.map((item) => item.taskId), ['moved', 'fresh']);
});

test('an identifier says which task and which day', () => {
  assert.deepEqual(readReminderId(reminderId('a-b', '2026-12-28')), { taskId: 'a-b', dayKey: '2026-12-28' });
  assert.deepEqual(readReminderId('later:a-b'), { taskId: 'a-b', dayKey: null });
  assert.equal(readReminderId('focus-deadline-1'), null);
});
