import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { SchedulableTriggerInputTypes, scheduleNotificationAsync } from 'expo-notifications';

import {
  abandonSession, deleteSessionsStartedBefore, finishSession, insertSession, lastClosedSession, pauseSession, resumeSession, runningSession, updateSession,
  type FocusRow,
} from '@/db';
import {
  BREAK_MINUTES, createFocusLock, deadlineAlert, deadlineNotificationId, elapsedSeconds, finishedAtMs, offersBreak, pauseLength, playbackActive,
  type SessionTimes,
} from '@/domain/focusLifecycle';
import { LIMITS } from '@/domain/limits';
import { nowIso } from '@/domain/time';
import { useFocusLoop } from '@/services/focusAudio';
import { REMINDER_CHANNEL_ID, askForNotifications, cancelNotification } from '@/services/notifications';
import { useOrganice } from '@/state/organice';

export type FocusSound = FocusRow['sound'];

type FocusControls = {
  /** The session on the dial, running or paused. */
  session: FocusRow | null;
  /** A focus just ended and its break has not been started or skipped. */
  breakOffered: boolean;
  start: (input: { minutes: number; sound: FocusSound; taskId: string | null }) => Promise<void>;
  startBreak: () => Promise<void>;
  skipBreak: () => void;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  setSound: (sound: FocusSound) => Promise<void>;
};

const Context = createContext<FocusControls | null>(null);

export function sessionTimes(row: FocusRow): SessionTimes {
  return {
    id: row.id,
    phase: row.phase,
    mode: row.mode,
    plannedSeconds: row.planned_seconds,
    startedAtMs: new Date(row.started_at).getTime(),
    pausedAtMs: row.paused_at ? new Date(row.paused_at).getTime() : null,
    pausedSeconds: row.paused_seconds,
  };
}

export function FocusRuntimeProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { loaded } = useOrganice();
  const [session, setSession] = useState<FocusRow | null>(null);
  const [breakOffered, setBreakOffered] = useState(false);
  const current = useRef<FocusRow | null>(null);
  const skipped = useRef<string | null>(null);
  const [lock] = useState(createFocusLock);

  /** Reads the truth from the database, closes a session whose time is over, and sets its alert. */
  const settle = useCallback(async () => {
    let row = await runningSession(db);
    if (row) {
      const times = sessionTimes(row);
      const end = finishedAtMs(times, Date.now());
      if (end != null) {
        await finishSession(db, row.id, new Date(end).toISOString(), elapsedSeconds(times, end));
        row = null;
      }
    }
    current.current = row;
    setSession(row);
    setBreakOffered(row == null && offersBreak(await lastClosedSession(db), skipped.current, Date.now()));
    const alert = deadlineAlert(row ? sessionTimes(row) : null, Date.now());
    if (alert) {
      // The same id replaces the one before it, so there is never a second alert.
      await scheduleNotificationAsync({
        identifier: alert.identifier,
        content: { title: alert.title, body: alert.body, data: { url: '/focus' }, sound: 'default' },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: new Date(alert.at), channelId: REMINDER_CHANNEL_ID },
      }).catch(() => undefined);
    }
  }, [db]);

  const change = useCallback((work: () => Promise<void>) => lock(async () => {
    try {
      await work();
    } finally {
      await settle();
    }
  }), [lock, settle]);

  /** Closes a session whose time is over. True when it is. */
  const endIfOver = useCallback((): boolean => {
    const row = current.current;
    if (!row || finishedAtMs(sessionTimes(row), Date.now()) == null) return false;
    change(async () => undefined).catch(() => undefined);
    return true;
  }, [change]);

  // This provider stays for as long as the app does, so leaving the timer keeps the sound.
  useFocusLoop(session?.sound ?? 'silence', playbackActive(session), endIfOver);

  useEffect(() => {
    if (!loaded) return;
    const cutoff = new Date(Date.now() - LIMITS.focusDays * 24 * 60 * 60 * 1000).toISOString();
    change(() => deleteSessionsStartedBefore(db, cutoff)).catch(() => undefined);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') change(async () => undefined).catch(() => undefined);
    });
    const timer = setInterval(endIfOver, 1000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [change, db, endIfOver, loaded]);

  const value = useMemo<FocusControls>(() => ({
    session,
    breakOffered,
    start: async ({ minutes, sound, taskId }) => {
      await askForNotifications().catch(() => undefined);
      await change(async () => {
        await insertSession(db, { mode: 'countdown', phase: 'focus', planned_seconds: Math.trunc(minutes) * 60, sound, task_id: taskId, started_at: nowIso() });
      });
    },
    startBreak: () => change(async () => {
      await insertSession(db, { mode: 'countdown', phase: 'break', planned_seconds: BREAK_MINUTES * 60, sound: 'silence', started_at: nowIso() });
    }),
    skipBreak: () => {
      setBreakOffered(false);
      lastClosedSession(db).then((row) => { skipped.current = row?.id ?? null; }).catch(() => undefined);
    },
    pause: () => change(async () => {
      const row = await runningSession(db);
      if (!row) return;
      await pauseSession(db, row.id, nowIso());
      await cancelNotification(deadlineNotificationId(row.id));
    }),
    resume: () => change(async () => {
      const row = await runningSession(db);
      if (row) await resumeSession(db, row.id, pauseLength(sessionTimes(row), Date.now()));
    }),
    stop: () => change(async () => {
      const row = await runningSession(db);
      if (!row) return;
      const now = Date.now();
      await abandonSession(db, row.id, new Date(now).toISOString(), elapsedSeconds(sessionTimes(row), now));
      await cancelNotification(deadlineNotificationId(row.id));
    }),
    setSound: (sound) => change(async () => {
      const row = await runningSession(db);
      if (row?.phase === 'focus') await updateSession(db, row.id, { sound });
    }),
  }), [breakOffered, change, db, session]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useFocusRuntime(): FocusControls {
  const value = useContext(Context);
  if (!value) throw new Error('FocusRuntimeProvider is missing.');
  return value;
}
