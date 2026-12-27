import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCapture } from '../../src/domain/capture.ts';

// Monday 28 December 2026, 10:00 AM.
const now = new Date(2026, 11, 28, 10, 0, 0);
const lists = [{ id: 'inbox', name: 'Inbox' }, { id: 'school', name: 'School' }, { id: 'side', name: 'Side project' }];
const read = (line: string, extra = {}) => parseCapture(line, { now, lists, ...extra });

test('one line fills the day, the time and the list', () => {
  const result = read('Pay rent tomorrow 5pm #school');
  assert.equal(result.title, 'Pay rent');
  assert.equal(result.dateKey, '2026-12-29');
  assert.equal(result.minute, 17 * 60);
  assert.equal(result.listId, 'school');
  assert.deepEqual(result.tokens.map((token) => token.label), ['Tomorrow', '5:00 PM', 'School']);
});

test('a plain line stays a plain title', () => {
  for (const line of ['Run 30 minutes', 'Exam for 2 hours', 'Pay !!', 'Email Mark about chapter 5', 'Buy 2 eggs', 'Sat scores', 'Read 1984', 'Fix the sun visor', 'Wow!', 'Plan for 3 guests']) {
    const result = read(line);
    assert.equal(result.title, line);
    assert.equal(result.dateKey, null, line);
    assert.deepEqual(result.tokens, [], line);
  }
});

test('Tagalog and Taglish day and time words work', () => {
  assert.equal(read('Bayad kuryente bukas').dateKey, '2026-12-29');
  assert.equal(read('Bayad kuryente bukas').title, 'Bayad kuryente');
  assert.equal(read('Laba sa Linggo').dateKey, '2027-01-03');
  const call = read('Tawag kay Mama ngayon alas-7 ng gabi');
  assert.equal(call.title, 'Tawag kay Mama');
  assert.equal(call.minute, 19 * 60);
  assert.equal(call.dateKey, '2026-12-28');
  assert.equal(read('Pasok alas otso ng umaga bukas').minute, 8 * 60);
  const daily = read('Inom gamot araw-araw 9pm');
  assert.equal(daily.repeatKind, 'daily');
  assert.equal(daily.title, 'Inom gamot');
  assert.deepEqual(read('Gym tuwing Lunes at Biyernes').repeatDays, [1, 5]);
});

test('weekday names point forward, and "next" skips the current week', () => {
  assert.equal(read('Report friday').dateKey, '2027-01-01');
  assert.equal(read('Report monday').dateKey, '2027-01-04');
  assert.equal(read('Report next friday').dateKey, '2027-01-08');
  assert.equal(read('Report next week').dateKey, '2027-01-04');
  assert.equal(read('Clean this weekend').dateKey, '2027-01-02');
  assert.equal(read('Renew in 2 weeks').dateKey, '2027-01-11');
});

test('a written date that has passed means next year, and an impossible one stays in the title', () => {
  assert.equal(read('Dentist Jan 5').dateKey, '2027-01-05');
  assert.equal(read('Party 31 Dec').dateKey, '2026-12-31');
  assert.equal(read('File 2027-02-30').dateKey, null);
});

test('a time without a day is today, or tomorrow once it has passed', () => {
  assert.equal(read('Call at 3').minute, 15 * 60);
  assert.equal(read('Call at 3').dateKey, '2026-12-28');
  assert.equal(read('Standup 9am').dateKey, '2026-12-29');
});

test('a repeat always gets a first day', () => {
  const trash = read('Trash every thu');
  assert.equal(trash.repeatKind, 'weekly');
  assert.deepEqual(trash.repeatDays, [4]);
  assert.equal(trash.dateKey, '2026-12-31');
  assert.deepEqual(read('Vitamins every weekday').repeatDays, [1, 2, 3, 4, 5]);
});

test('a refused token goes back into the title', () => {
  const result = read('Bukas ang tindahan', { ignore: ['date'] });
  assert.equal(result.title, 'Bukas ang tindahan');
  assert.equal(result.dateKey, null);
});

test('an unknown list stays in the title', () => {
  assert.equal(read('Fix #42').title, 'Fix #42');
  assert.equal(read('Sketch #side').listId, 'side');
});

test('the calendar day is only a default', () => {
  assert.equal(read('Buy cake', { defaultDateKey: '2027-01-20' }).dateKey, '2027-01-20');
  assert.equal(read('Buy cake tomorrow', { defaultDateKey: '2027-01-20' }).dateKey, '2026-12-29');
});

test('small words in front of a time leave with it', () => {
  const read = (line: string) => parseCapture(line, { now: new Date(2026, 11, 28, 2, 29) });
  assert.deepEqual([read('Labada bukas ng 7am').title, read('Labada bukas ng 7am').minute], ['Labada', 420]);
  assert.deepEqual([read('Simba tuwing linggo 8 ng umaga').title, read('Simba tuwing linggo 8 ng umaga').minute], ['Simba', 480]);
  assert.deepEqual([read('Call at 7 in the morning').title, read('Call at 7 in the morning').minute], ['Call', 420]);
  assert.equal(read('Pay bills ng bahay').title, 'Pay bills ng bahay');
});

test('several weekdays can be typed with or without commas', () => {
  const now = new Date(2026, 11, 28, 2, 29);
  for (const line of ['Gym every mon wed fri 6pm', 'Gym every mon, wed and fri 6pm', 'Gym every mon/wed/fri at 6pm']) {
    const read = parseCapture(line, { now });
    assert.equal(read.title, 'Gym', line);
    assert.deepEqual(read.repeatDays, [1, 3, 5], line);
    assert.equal(read.minute, 18 * 60, line);
  }
  assert.deepEqual(parseCapture('Rest every weekend', { now }).repeatDays, [6, 7]);
});
