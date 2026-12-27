import { addLocalDays, atLocalMinutes, isDateKey, isoWeekday, localDateKey, minutesOfDay, parseLocalDateKey, readDue } from './time.ts';

// What belongs to a day. Nothing is ever "overdue": an open task from an earlier day is
// simply part of today until it is done. The stored date is not changed by that.

export type DayTask = {
  id: string;
  title: string;
  status: 'open' | 'completed';
  all_day: number;
  due_at: string | null;
  repeat_kind: string;
  repeat_days: string | null;
  repeat_month_day: number | null;
  completed_at: string | null;
};

/** One finished round of a repeating task. */
export type DoneRound = { id: string; task_id: string; title: string; occurrence_due_at: string; completed_at: string };

export type DayItem = {
  key: string;
  taskId: string;
  title: string;
  minute: number | null;
  done: boolean;
  /** Set when this line is a finished round of a repeating task. */
  roundId: string | null;
  /** False for a round that has not come yet, and for old finished rounds. */
  canToggle: boolean;
};

export function dueDayKey(task: Pick<DayTask, 'due_at' | 'all_day'>): string | null {
  if (!task.due_at) return null;
  const due = readDue(task.due_at, task.all_day === 1);
  return Number.isNaN(due.getTime()) ? null : localDateKey(due);
}

/** The day an open task belongs to now. An unfinished one moves along with today. */
export function openDayKey(task: Pick<DayTask, 'due_at' | 'all_day'>, todayKey: string): string | null {
  const due = dueDayKey(task);
  return due != null && due < todayKey ? todayKey : due;
}

export function taskMinute(task: Pick<DayTask, 'due_at' | 'all_day'>): number | null {
  if (!task.due_at || task.all_day === 1) return null;
  const due = readDue(task.due_at, false);
  return Number.isNaN(due.getTime()) ? null : minutesOfDay(due);
}

/** Whether an open task shows on a day. Later rounds of a repeating task are worked out here. */
export function showsOn(task: DayTask, dayKey: string, todayKey: string): boolean {
  const first = openDayKey(task, todayKey);
  if (first == null || dayKey < first) return false;
  if (dayKey === first) return true;
  if (task.repeat_kind === 'daily') return true;
  const day = parseLocalDateKey(dayKey);
  if (task.repeat_kind === 'weekly') {
    const days = weekdays(task.repeat_days);
    return (days.length > 0 ? days : [isoWeekday(readDue(task.due_at ?? '', task.all_day === 1))]).includes(isoWeekday(day));
  }
  if (task.repeat_kind === 'monthly') {
    const anchor = task.repeat_month_day ?? readDue(task.due_at ?? '', task.all_day === 1).getDate();
    const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
    return day.getDate() === Math.min(anchor, last);
  }
  return false;
}

function finishedDayKey(due: string, completedAt: string): string {
  const done = localDateKey(new Date(completedAt));
  return due > done ? due : done;
}

export function itemsForDay(input: {
  open: readonly DayTask[];
  completed: readonly DayTask[];
  rounds: readonly DoneRound[];
  dayKey: string;
  todayKey: string;
}): DayItem[] {
  const { dayKey, todayKey } = input;
  const open: DayItem[] = [];
  for (const task of input.open) {
    if (!showsOn(task, dayKey, todayKey)) continue;
    open.push({
      key: `${task.id}:${dayKey}`,
      taskId: task.id,
      title: task.title,
      minute: taskMinute(task),
      done: false,
      roundId: null,
      canToggle: openDayKey(task, todayKey) === dayKey,
    });
  }
  const done: DayItem[] = [];
  for (const task of input.completed) {
    const due = dueDayKey(task);
    if (due == null || !task.completed_at || finishedDayKey(due, task.completed_at) !== dayKey) continue;
    done.push({
      key: `${task.id}:${dayKey}`,
      taskId: task.id,
      title: task.title,
      minute: taskMinute(task),
      done: true,
      roundId: null,
      canToggle: true,
    });
  }
  const seen = new Set<string>();
  for (const round of input.rounds) {
    const allDay = isDateKey(round.occurrence_due_at);
    const due = localDateKey(readDue(round.occurrence_due_at, allDay));
    if (seen.has(round.task_id) || finishedDayKey(due, round.completed_at) !== dayKey) continue;
    seen.add(round.task_id);
    done.push({
      key: `${round.task_id}:${dayKey}:done`,
      taskId: round.task_id,
      title: round.title,
      minute: allDay ? null : minutesOfDay(readDue(round.occurrence_due_at, false)),
      done: true,
      roundId: round.id,
      canToggle: dayKey >= todayKey,
    });
  }
  return [...open.sort(byMinute), ...done.sort(byMinute)];
}

// Tasks with a time come first, in clock order. The sort is stable, so the rest keep their order.
function byMinute(left: DayItem, right: DayItem): number {
  return (left.minute ?? 1440) - (right.minute ?? 1440);
}

/** Days that get a dot. A task that is there every day would mark them all, so it marks none. */
export function markedDays(open: readonly DayTask[], days: readonly string[], todayKey: string): Set<string> {
  const marked = new Set<string>();
  const tasks = open.filter((task) => task.repeat_kind !== 'daily' && task.due_at);
  for (const day of days) {
    if (tasks.some((task) => showsOn(task, day, todayKey))) marked.add(day);
  }
  return marked;
}

/** The stored form of a day and a clock time. No time means any time that day. */
export function dueFor(dayKey: string | null, minute: number | null): { due_at: string | null; all_day: number } {
  if (!dayKey) return { due_at: null, all_day: 0 };
  if (minute == null) return { due_at: dayKey, all_day: 1 };
  return { due_at: atLocalMinutes(parseLocalDateKey(dayKey), minute).toISOString(), all_day: 0 };
}

/** The date a repeating task goes back to when a finished round is undone. */
export function dueAfterUndo(task: Pick<DayTask, 'due_at' | 'all_day'>, occurrence: string): string {
  const day = localDateKey(readDue(occurrence, isDateKey(occurrence)));
  return dueFor(day, taskMinute(task)).due_at ?? day;
}

export function endOfLocalDay(date: Date): Date {
  return new Date(addLocalDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), 1).getTime() - 1);
}

function weekdays(stored: string | null): number[] {
  return (stored ?? '').split(',').map(Number).filter((day) => day >= 1 && day <= 7);
}
