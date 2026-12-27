import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFocusLock, deadlineAlert, deadlineMs, elapsedSeconds, finishedAtMs, offersBreak, pauseLength, playbackActive, secondsLeft, type SessionTimes,
} from '../../src/domain/focusLifecycle.ts';

const session = (extra: Partial<SessionTimes> = {}): SessionTimes => ({
  id: 's', phase: 'focus', mode: 'countdown', plannedSeconds: 600, startedAtMs: 0, pausedAtMs: null, pausedSeconds: 0, ...extra,
});

test('a session ends at its planned time, also when the app was closed', () => {
  assert.equal(finishedAtMs(session(), 599_999), null);
  assert.equal(finishedAtMs(session(), 600_000), 600_000);
  assert.equal(finishedAtMs(session(), 9_000_000), 600_000);
});

test('a pause stops the clock and moves the end', () => {
  const paused = session({ pausedAtMs: 60_000 });
  assert.equal(deadlineMs(paused), null);
  assert.equal(finishedAtMs(paused, 9_000_000), null);
  assert.equal(secondsLeft(paused, 9_000_000), 540);
  assert.equal(pauseLength(paused, 90_000), 30);
  const going = session({ pausedSeconds: 30 });
  assert.equal(secondsLeft(going, 90_000), 540);
  assert.equal(elapsedSeconds(going, 90_000), 60);
  assert.equal(finishedAtMs(going, 630_000), 630_000);
});

test('the clock shows whole seconds and never leaves its range', () => {
  assert.equal(secondsLeft(session(), 1), 600);
  assert.equal(secondsLeft(session(), 1001), 599);
  assert.equal(secondsLeft(session(), 700_000), 0);
  assert.equal(secondsLeft(session(), -5000), 600);
});

test('a count-up session from an older version is closed', () => {
  assert.equal(finishedAtMs(session({ mode: 'countup', plannedSeconds: null }), 42_000), 42_000);
  assert.equal(elapsedSeconds(session({ mode: 'countup', plannedSeconds: null }), 42_000), 42);
});

test('the break is offered after a finished focus, not after a stop, a skip, or a long time', () => {
  const last = { id: 'a', phase: 'focus', status: 'completed', ended_at: new Date(1_000_000).toISOString() };
  assert.equal(offersBreak(last, null, 1_060_000), true);
  assert.equal(offersBreak(last, 'a', 1_060_000), false);
  assert.equal(offersBreak({ ...last, status: 'abandoned' }, null, 1_060_000), false);
  assert.equal(offersBreak({ ...last, phase: 'break' }, null, 1_060_000), false);
  assert.equal(offersBreak(last, null, 1_000_000 + 31 * 60_000), false);
  assert.equal(offersBreak(null, null, 0), false);
});

test('a running session has one alert and a paused one has none', () => {
  assert.deepEqual(deadlineAlert(session(), 0)?.at, 600_000);
  assert.equal(deadlineAlert(session({ phase: 'break' }), 0)?.title, 'Break is over');
  assert.equal(deadlineAlert(session({ pausedAtMs: 5 }), 10), null);
  assert.equal(deadlineAlert(session(), 600_000), null);
});

test('sound plays only while a focus is running', () => {
  assert.equal(playbackActive({ phase: 'focus', sound: 'rain', paused_at: null }), true);
  assert.equal(playbackActive({ phase: 'focus', sound: 'rain', paused_at: 'x' }), false);
  assert.equal(playbackActive({ phase: 'break', sound: 'rain', paused_at: null }), false);
  assert.equal(playbackActive({ phase: 'focus', sound: 'silence', paused_at: null }), false);
  assert.equal(playbackActive(null), false);
});

test('work under the lock runs in order, also after a failure', async () => {
  const run = createFocusLock();
  const seen: number[] = [];
  const first = run(async () => { await new Promise((done) => setTimeout(done, 5)); seen.push(1); throw new Error('no'); });
  const second = run(async () => { seen.push(2); });
  await assert.rejects(first);
  await second;
  assert.deepEqual(seen, [1, 2]);
});
