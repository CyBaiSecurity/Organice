// A session is one stretch of focus or one break. It can be paused. The end is always worked
// out from stored times, so closing the app or restarting the phone does not lose it.

export type FocusPhase = 'focus' | 'break';

export type SessionTimes = {
  id: string;
  phase: FocusPhase;
  mode: 'countdown' | 'countup';
  plannedSeconds: number | null;
  startedAtMs: number;
  pausedAtMs: number | null;
  pausedSeconds: number;
};

export const BREAK_MINUTES = 5;
/** How long after a focus ends the app still offers the break. */
const OFFER_MS = 30 * 60 * 1000;

/** Null while paused, because nobody knows yet when it will end. */
export function deadlineMs(session: SessionTimes): number | null {
  if (session.pausedAtMs != null || session.plannedSeconds == null) return null;
  return session.startedAtMs + (session.plannedSeconds + session.pausedSeconds) * 1000;
}

export function elapsedSeconds(session: SessionTimes, nowMs: number): number {
  const until = session.pausedAtMs ?? nowMs;
  const spent = Math.max(0, Math.round((until - session.startedAtMs) / 1000) - session.pausedSeconds);
  return session.plannedSeconds == null ? spent : Math.min(session.plannedSeconds, spent);
}

/** Whole seconds to show. It reaches 0 only when the time is really over. */
export function secondsLeft(session: SessionTimes, nowMs: number): number {
  if (session.plannedSeconds == null) return 0;
  const until = session.pausedAtMs ?? nowMs;
  const left = session.startedAtMs + (session.plannedSeconds + session.pausedSeconds) * 1000 - until;
  return Math.min(session.plannedSeconds, Math.max(0, Math.ceil(left / 1000)));
}

export function finishedAtMs(session: SessionTimes, nowMs: number): number | null {
  // Counting up was removed. A session an older version left running is closed as it stands.
  if (session.mode === 'countup') return nowMs;
  const end = deadlineMs(session);
  return end != null && nowMs >= end ? end : null;
}

/** The seconds to add when a pause ends now. */
export function pauseLength(session: SessionTimes, nowMs: number): number {
  return session.pausedAtMs == null ? 0 : Math.max(0, Math.round((nowMs - session.pausedAtMs) / 1000));
}

export function offersBreak(
  last: { id: string; phase: string; status: string; ended_at: string | null } | null,
  skippedId: string | null,
  nowMs: number,
): boolean {
  if (!last || last.phase !== 'focus' || last.status !== 'completed' || !last.ended_at || last.id === skippedId) return false;
  const since = nowMs - new Date(last.ended_at).getTime();
  return since >= 0 && since < OFFER_MS;
}

// The id comes from the session row, so a restarted app can still take the notification away.
export function deadlineNotificationId(sessionId: string): string {
  return `focus-deadline-${sessionId}`;
}

export type DeadlineAlert = { identifier: string; at: number; title: string; body: string };

export function deadlineAlert(session: SessionTimes | null, nowMs: number): DeadlineAlert | null {
  if (!session || session.mode === 'countup') return null;
  const at = deadlineMs(session);
  if (at == null || at <= nowMs) return null;
  return {
    identifier: deadlineNotificationId(session.id),
    at,
    title: session.phase === 'break' ? 'Break is over' : 'Good work',
    body: session.phase === 'break' ? 'Ready when you are.' : 'Take a short break.',
  };
}

export function playbackActive(session: { phase: string; sound: string; paused_at: string | null } | null): boolean {
  return session != null && session.phase === 'focus' && session.paused_at == null && session.sound !== 'silence';
}

/** Runs one piece of work at a time, in order. */
export function createFocusLock() {
  let tail: Promise<void> = Promise.resolve();
  return function run<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work, work);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}
