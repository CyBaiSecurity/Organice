import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { completeTask, deleteTask, getLists, getTask, listDoneSince, listTasks, reopenTask, undoRound, type ListRow, type TaskRow } from '@/db';
import { itemsForDay, openDayKey, type DayItem, type DoneRound } from '@/domain/day';
import { planReminders } from '@/domain/reminderPlan';
import { addLocalDays, localDateKey, nowIso, startOfLocalDay } from '@/domain/time';
import { clearTaskNotifications, syncTaskReminders } from '@/services/notifications';
import { removeLinkedEvent, syncLinkedEvent } from '@/state/effects';
import { useOrganice } from '@/state/organice';

// Everything the screens show about tasks comes from here, so they always agree. After every
// change it is read again, and the reminders on the phone are matched to it.

type DayState = {
  ready: boolean;
  now: Date;
  todayKey: string;
  open: TaskRow[];
  completed: TaskRow[];
  rounds: DoneRound[];
  lists: ListRow[];
  inboxId: string | null;
  itemsOn: (dayKey: string) => DayItem[];
  /** Finished tasks are read back to this day. The calendar asks for more when it goes further. */
  needSince: (dayKey: string) => void;
  toggle: (item: Pick<DayItem, 'taskId' | 'done' | 'roundId'>) => Promise<void>;
  finish: (taskId: string, dayKey?: string | null) => Promise<void>;
  remove: (taskId: string) => Promise<void>;
  /** Call after writing a task somewhere else. */
  changed: (taskId?: string) => Promise<void>;
  /** The day new tasks go to, set by the calendar while it is open. */
  addDay: { current: string | null };
};

const Context = createContext<DayState | null>(null);

export function report(error: unknown) {
  // Our own messages are short and plain. A message from the phone's insides helps nobody.
  const text = error instanceof Error ? error.message : '';
  const plain = text.length > 0 && text.length < 90 && !/[{}<>:;=_\\]|exception|null|undefined/i.test(text);
  Alert.alert('That did not work', plain ? text : 'Please try again.');
}

type Loaded = Pick<DayState, 'open' | 'completed' | 'rounds' | 'lists'>;

export function DayProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { settings, loaded: settingsLoaded } = useOrganice();
  const [now, setNow] = useState(() => new Date());
  const [data, setData] = useState<Loaded | null>(null);
  const [since, setSince] = useState(() => localDateKey(addLocalDays(startOfLocalDay(new Date()), -45)));
  const addDay = useRef<string | null>(null);
  const request = useRef(0);
  const todayKey = localDateKey(now);
  const offset = settings.default_reminder_offset;

  const load = useCallback(async () => {
    const ticket = (request.current += 1);
    const [open, done, lists] = await Promise.all([
      listTasks(db, { status: 'open' }),
      listDoneSince(db, new Date(`${since}T00:00:00`).toISOString()),
      getLists(db),
    ]);
    if (ticket !== request.current) return;
    setData({ open, completed: done.tasks, rounds: done.rounds, lists });
  }, [db, since]);

  useEffect(() => {
    load().catch(report);
  }, [load]);

  // The clock moves once a minute and when the app comes back, so a new day starts by itself.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(() => {
        setNow(new Date());
        arm();
      }, 60_000 - (Date.now() % 60_000) + 50);
    };
    arm();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      clearTimeout(timer);
      setNow(new Date());
      arm();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  const open = data?.open;
  const [woken, setWoken] = useState(0);
  useEffect(() => {
    // Permission can be given in the phone settings, so reminders are matched again on return.
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') setWoken((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);

  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!open || !settingsLoaded) return;
    const run = () => syncTaskReminders(planReminders({ tasks: open, now: new Date(), offset }), new Set(open.map((task) => task.id)));
    queue.current = queue.current.then(run, run).catch(() => undefined);
  }, [open, offset, settingsLoaded, todayKey, woken]);

  const changed = useCallback(async (taskId?: string) => {
    await load();
    // The phone calendar can be slow or refuse. The task itself is already saved.
    if (taskId) syncLinkedEvent(db, taskId).catch(() => undefined);
  }, [db, load]);

  const finish = useCallback(async (taskId: string, dayKey?: string | null) => {
    try {
      const task = await getTask(db, taskId);
      if (!task || task.status !== 'open') return;
      // "Done" on yesterday's reminder must not finish today's round of the same task.
      const current = openDayKey(task, localDateKey(new Date()));
      if (dayKey && task.repeat_kind !== 'none' && current != null && dayKey < current && current > localDateKey(new Date())) return;
      await completeTask(db, taskId, nowIso());
      clearTaskNotifications(taskId).catch(() => undefined);
      await changed(taskId);
    } catch (error) {
      report(error);
    }
  }, [changed, db]);

  // Two quick taps on one circle would finish it and the next round too.
  const busy = useRef(new Set<string>());
  const toggle = useCallback(async (item: Pick<DayItem, 'taskId' | 'done' | 'roundId'>) => {
    if (busy.current.has(item.taskId)) return;
    busy.current.add(item.taskId);
    try {
      if (!item.done) await finish(item.taskId);
      else {
        if (item.roundId) await undoRound(db, item.roundId);
        else await reopenTask(db, item.taskId);
        await changed(item.taskId);
      }
    } catch (error) {
      report(error);
    } finally {
      busy.current.delete(item.taskId);
    }
  }, [changed, db, finish]);

  const remove = useCallback(async (taskId: string) => {
    const task = await getTask(db, taskId);
    if (!task) return;
    await deleteTask(db, taskId);
    removeLinkedEvent(task).catch(() => undefined);
    clearTaskNotifications(taskId).catch(() => undefined);
    await changed();
  }, [changed, db]);

  const needSince = useCallback((dayKey: string) => setSince((current) => (dayKey < current ? dayKey : current)), []);

  const value = useMemo<DayState>(() => {
    const loaded = data ?? { open: [], completed: [], rounds: [], lists: [] };
    return {
      ready: data != null,
      now,
      todayKey,
      ...loaded,
      inboxId: loaded.lists.find((list) => list.is_inbox === 1)?.id ?? null,
      itemsOn: (dayKey) => itemsForDay({ ...loaded, dayKey, todayKey }),
      needSince,
      toggle,
      finish,
      remove,
      changed,
      addDay,
    };
  }, [data, now, todayKey, needSince, toggle, finish, remove, changed]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useDay(): DayState {
  const value = useContext(Context);
  if (!value) throw new Error('DayProvider is missing.');
  return value;
}
