import { openDayKey, showsOn, taskMinute, type DayTask } from './day.ts';
import { addLocalDays, atLocalMinutes, localDateKey, parseLocalDateKey, startOfLocalDay } from './time.ts';

// The whole list of task reminders the phone should hold. It is rebuilt after every change
// and compared with what is there, so a reminder can not be left behind or doubled.
// Rounds of repeating tasks are planned ahead, so they arrive even if the app stays closed.

export type PlannedReminder = { identifier: string; taskId: string; title: string; body: string; at: number };

const ROUNDS = 7;
const LOOK_AHEAD_DAYS = 35;
// iOS keeps 64 pending notifications for an app. The rest is left for the routine and the timer.
const MOST = 40;

export const REMINDER_PREFIX = 'task:';
export const LATER_PREFIX = 'later:';

export function reminderId(taskId: string, dayKey: string): string {
  return `${REMINDER_PREFIX}${taskId}:${dayKey}`;
}

/** The task and the day a reminder was about, or null when it is not a task reminder. */
export function readReminderId(identifier: string): { taskId: string; dayKey: string | null } | null {
  if (identifier.startsWith(LATER_PREFIX)) return { taskId: identifier.slice(LATER_PREFIX.length), dayKey: null };
  const match = /^task:(.+):(\d{4}-\d{2}-\d{2})$/.exec(identifier);
  return match ? { taskId: match[1], dayKey: match[2] } : null;
}

export function planReminders(input: { tasks: readonly DayTask[]; now: Date; offset: number | null }): PlannedReminder[] {
  if (input.offset == null) return [];
  const now = input.now.getTime();
  const today = startOfLocalDay(input.now);
  const todayKey = localDateKey(today);
  const plan: PlannedReminder[] = [];
  for (const task of input.tasks) {
    const minute = taskMinute(task);
    const first = openDayKey(task, todayKey);
    if (task.status !== 'open' || minute == null || first == null) continue;
    const add = (dayKey: string): boolean => {
      const due = atLocalMinutes(parseLocalDateKey(dayKey), minute).getTime();
      // Added at 2:50 for 3:00 with "15 minutes before": the time itself is still worth a reminder.
      const at = due - (input.offset ?? 0) * 60_000 > now ? due - (input.offset ?? 0) * 60_000 : due;
      if (at <= now) return false;
      plan.push({
        identifier: reminderId(task.id, dayKey),
        taskId: task.id,
        title: task.title,
        body: at === due ? 'It is time.' : `At ${clock(minute)}`,
        at,
      });
      return true;
    };
    if (task.repeat_kind === 'none' || task.repeat_kind === 'after_complete') {
      add(first);
      continue;
    }
    const start = parseLocalDateKey(first);
    for (let offset = 0, rounds = 0; offset < LOOK_AHEAD_DAYS && rounds < ROUNDS; offset += 1) {
      const dayKey = localDateKey(addLocalDays(start, offset));
      if (showsOn(task, dayKey, todayKey) && add(dayKey)) rounds += 1;
    }
  }
  return plan.sort((left, right) => left.at - right.at || left.identifier.localeCompare(right.identifier)).slice(0, MOST);
}

export type PendingReminder = { identifier: string; title: string | null; url: string | null; at: number | null };

/** Compares the plan with the phone. Reminders from older versions of the app are taken away too. */
export function reminderChanges(
  plan: readonly PlannedReminder[],
  pending: readonly PendingReminder[],
  openIds: ReadonlySet<string>,
): { cancel: string[]; schedule: PlannedReminder[] } {
  const wanted = new Map(plan.map((item) => [item.identifier, item]));
  const kept = new Set<string>();
  const cancel: string[] = [];
  for (const item of pending) {
    if (item.identifier.startsWith(LATER_PREFIX)) {
      if (!openIds.has(item.identifier.slice(LATER_PREFIX.length))) cancel.push(item.identifier);
      continue;
    }
    const ours = item.identifier.startsWith(REMINDER_PREFIX) || /^\/(task|habit)\//.test(item.url ?? '');
    if (!ours) continue;
    const match = wanted.get(item.identifier);
    if (match && match.title === item.title && match.at === item.at) kept.add(item.identifier);
    else cancel.push(item.identifier);
  }
  return { cancel, schedule: plan.filter((item) => !kept.has(item.identifier)) };
}

function clock(minute: number): string {
  const hour = Math.floor(minute / 60);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}
