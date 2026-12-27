import { parseCapture, type CaptureKind } from './capture.ts';
import { dueDayKey, openDayKey, taskMinute, type DayTask } from './day.ts';
import { addLocalDays, localDateKey, minutesOfDay, startOfLocalDay } from './time.ts';

// The Add and Change sheets. What the person taps always wins. For the rest, the typed words
// decide ("bukas 5pm"), and the buttons show what was understood before anything is saved.

export type Repeat = { kind: 'none' | 'daily' | 'weekly' | 'monthly' | 'after_complete'; days: string | null };

export const NO_REPEAT: Repeat = { kind: 'none', days: null };

export type FormPick = {
  text: string;
  /** Undefined means not touched. Null means no day. */
  dayKey?: string | null;
  repeat?: Repeat;
  minute?: number | null;
  listId?: string | null;
};

export type FormResult = { title: string; dayKey: string | null; minute: number | null; repeat: Repeat; listId: string | null };

export function readNewTask(
  pick: FormPick,
  options: { now: Date; lists: readonly { id: string; name: string }[]; defaultDayKey: string | null },
): FormResult {
  const { now } = options;
  const todayKey = localDateKey(now);
  const ignore: CaptureKind[] = [];
  if (pick.dayKey !== undefined || pick.repeat !== undefined) ignore.push('date', 'repeat');
  if (pick.minute !== undefined) ignore.push('time');
  if (pick.listId !== undefined) ignore.push('list');
  const parsed = parseCapture(pick.text, { now, lists: options.lists, ignore });
  const repeat: Repeat = pick.repeat ?? (parsed.repeatKind === 'none' ? NO_REPEAT : { kind: parsed.repeatKind, days: parsed.repeatDays.join(',') || null });
  const minute = pick.minute !== undefined ? pick.minute : parsed.minute;
  let dayKey = pick.dayKey ?? parsed.dateKey ?? options.defaultDayKey ?? (minute != null || repeat.kind !== 'none' ? todayKey : null);
  // 9:00 AM set in the afternoon, with no day chosen, can only mean the next one.
  const daySaid = pick.dayKey != null || parsed.tokens.some((token) => token.kind === 'date') || (options.defaultDayKey != null && options.defaultDayKey !== todayKey);
  if (!daySaid && dayKey === todayKey && minute != null && minute <= minutesOfDay(now)) {
    dayKey = localDateKey(addLocalDays(startOfLocalDay(now), 1));
  }
  return { title: parsed.title, dayKey, minute: dayKey ? minute : null, repeat, listId: pick.listId ?? parsed.listId };
}

export function readChangedTask(pick: FormPick, task: DayTask & { list_id: string }, now: Date): FormResult & { moved: boolean } {
  const todayKey = localDateKey(now);
  const stored: Repeat = { kind: task.repeat_kind as Repeat['kind'], days: task.repeat_days };
  const minute = pick.minute !== undefined ? pick.minute : taskMinute(task);
  let dayKey = pick.dayKey !== undefined ? pick.dayKey : openDayKey(task, todayKey);
  const repeat = pick.repeat ?? stored;
  if (dayKey == null && (minute != null || repeat.kind !== 'none') && pick.dayKey === undefined) dayKey = todayKey;
  return {
    title: pick.text.trim(),
    dayKey,
    minute: dayKey ? minute : null,
    repeat: dayKey ? repeat : NO_REPEAT,
    listId: pick.listId !== undefined ? pick.listId : task.list_id,
    // A new time alone does not move a task that is left from an earlier day off its rhythm.
    moved: dayKey !== openDayKey(task, todayKey) || minute !== taskMinute(task) || repeat.kind !== stored.kind || repeat.days !== stored.days,
  };
}

/** The day to store. A repeating task keeps its own date when only the time changes. */
export function storedDayFor(result: FormResult, task: DayTask, todayKey: string): string | null {
  const sameDay = result.dayKey === openDayKey(task, todayKey);
  return sameDay && result.repeat.kind !== 'none' && result.repeat.kind !== 'daily' ? dueDayKey(task) : result.dayKey;
}
