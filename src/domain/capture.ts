import type { RepeatKind } from './repeat.ts';
import { addLocalDays, isoWeekday, localDateKey, minutesOfDay, parseLocalDateKey, startOfLocalDay } from './time.ts';

// Reads one typed line, such as "Pay rent tomorrow 5pm #Home", and says what it understood. It is a fixed set of patterns. Nothing is learned or sent anywhere.
// Every match is reported as a token, so the screen can show it and the person can refuse it.

export type CaptureKind = 'date' | 'time' | 'list' | 'repeat';

export type CaptureToken = { kind: CaptureKind; label: string };

export type CaptureResult = {
  title: string;
  dateKey: string | null;
  minute: number | null;
  listId: string | null;
  repeatKind: Extract<RepeatKind, 'none' | 'daily' | 'weekly' | 'monthly'>;
  repeatDays: number[];
  tokens: CaptureToken[];
};

export type CaptureOptions = {
  now: Date;
  lists?: readonly { id: string; name: string }[];
  /** The day to use when the line names none, for example a day picked in the calendar. */
  defaultDateKey?: string | null;
  ignore?: readonly CaptureKind[];
};

const OPEN = '(^|\\s)';
const CLOSE = '(?=$|[\\s,.;!?])';

const DAY_NAMES: Record<string, number> = {
  monday: 1, mon: 1, lunes: 1,
  tuesday: 2, tues: 2, tue: 2, martes: 2,
  wednesday: 3, wed: 3, miyerkules: 3,
  thursday: 4, thurs: 4, thu: 4, huwebes: 4,
  friday: 5, fri: 5, biyernes: 5,
  saturday: 6, sat: 6, sabado: 6,
  sunday: 7, sun: 7, linggo: 7,
};
const DAY_PATTERN = Object.keys(DAY_NAMES).sort((left, right) => right.length - left.length).join('|');

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_PATTERN =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const SPOKEN_HOURS: Record<string, number> = {
  una: 1, dos: 2, tres: 3, kuwatro: 4, kwatro: 4, singko: 5, sais: 6,
  siyete: 7, otso: 8, nuwebe: 9, diyes: 10, onse: 11, dose: 12,
};

const SHORT_DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseCapture(line: string, options: CaptureOptions): CaptureResult {
  const { now } = options;
  const today = startOfLocalDay(now);
  const ignored = new Set(options.ignore ?? []);
  const tokens: CaptureToken[] = [];
  let rest = ` ${line.replace(/\s+/g, ' ').trim()} `;

  // Removes the match and leaves one space, so neighbouring words do not join.
  function take(source: string): RegExpExecArray | null {
    const match = new RegExp(OPEN + source + CLOSE, 'i').exec(rest);
    if (!match) return null;
    rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
    return match;
  }

  let listId: string | null = null;
  if (!ignored.has('list')) {
    const found = matchList(rest, options.lists ?? []);
    if (found) {
      listId = found.list.id;
      rest = rest.replace(found.text, ' ');
      tokens.push({ kind: 'list', label: found.list.name });
    }
  }

  let repeatKind: CaptureResult['repeatKind'] = 'none';
  let repeatDays: number[] = [];
  if (!ignored.has('repeat')) {
    if (take('(every\\s?day|daily|araw[- ]araw)')) repeatKind = 'daily';
    else if (take('(every\\s+weekday)')) {
      repeatKind = 'weekly';
      repeatDays = [1, 2, 3, 4, 5];
    } else if (take('(every\\s+weekend)')) {
      repeatKind = 'weekly';
      repeatDays = [6, 7];
    } else if (take('(every\\s+month|monthly|buwan[- ]buwan)')) repeatKind = 'monthly';
    else {
      const named = take(`(?:every|tuwing)\\s+((?:${DAY_PATTERN})(?:(?:\\s*[,/&]\\s*(?:and\\s+)?|\\s+and\\s+|\\s+at\\s+|\\s+)(?:${DAY_PATTERN}))*)`);
      if (named) {
        repeatKind = 'weekly';
        const days = named[2].toLowerCase().match(new RegExp(DAY_PATTERN, 'g')) ?? [];
        repeatDays = [...new Set(days.map((day) => DAY_NAMES[day]))].sort((left, right) => left - right);
      } else if (take('(every\\s+week|weekly|linggo[- ]linggo)')) repeatKind = 'weekly';
    }
  }

  let day: Date | null = null;
  let suggestedMinute: number | null = null;
  if (!ignored.has('date')) {
    const found = takeDate(take, today);
    day = found?.day ?? null;
    suggestedMinute = found?.evening ? 20 * 60 : null;
  }

  let minute: number | null = null;
  if (!ignored.has('time')) {
    minute = takeTime(take);
    if (minute == null && suggestedMinute != null && suggestedMinute > minutesOfDay(now)) minute = suggestedMinute;
  }

  const spokenDay = day != null;
  if (!day && options.defaultDateKey) day = parseLocalDateKey(options.defaultDateKey);
  if (repeatKind === 'weekly' && repeatDays.length === 0) repeatDays = [isoWeekday(day ?? today)];
  if (!day && (minute != null || repeatKind !== 'none')) {
    const passed = minute != null && minute <= minutesOfDay(now);
    day = passed ? addLocalDays(today, 1) : today;
    if (repeatKind === 'weekly') {
      while (!repeatDays.includes(isoWeekday(day))) day = addLocalDays(day, 1);
    }
  }

  if (repeatKind !== 'none') tokens.push({ kind: 'repeat', label: repeatLabel(repeatKind, repeatDays) });
  if (minute != null) tokens.unshift({ kind: 'time', label: minuteLabel(minute) });
  if (day && (spokenDay || minute != null || repeatKind !== 'none')) {
    tokens.unshift({ kind: 'date', label: dayLabel(day, today) });
  }

  return {
    // A line with nothing to understand is kept exactly as it was typed.
    title: tokens.length === 0 ? rest.trim() : rest.replace(/\s+([,.;!?])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,;.-]+|[\s,;-]+$/g, ''),
    dateKey: day ? localDateKey(day) : null,
    minute: day ? minute : null,
    listId,
    repeatKind,
    repeatDays,
    tokens,
  };
}

export function dayLabel(day: Date, today: Date): string {
  const key = localDateKey(day);
  if (key === localDateKey(today)) return 'Today';
  if (key === localDateKey(addLocalDays(today, 1))) return 'Tomorrow';
  if (key === localDateKey(addLocalDays(today, -1))) return 'Yesterday';
  return `${SHORT_DAYS[isoWeekday(day)]}, ${SHORT_MONTHS[day.getMonth()]} ${day.getDate()}`;
}

function minuteLabel(total: number): string {
  const hour = Math.floor(total / 60);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(total % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

export function repeatLabel(kind: 'daily' | 'weekly' | 'monthly', days: number[]): string {
  if (kind === 'daily') return 'Every day';
  if (kind === 'monthly') return 'Every month';
  if (days.join() === '1,2,3,4,5') return 'Every weekday';
  return `Every ${days.map((day) => SHORT_DAYS[day]).join(', ')}`;
}

type Take = (source: string) => RegExpExecArray | null;

function takeDate(take: Take, today: Date): { day: Date; evening?: boolean } | null {
  if (take('(tonight|mamayang\\s+gabi)')) return { day: today, evening: true };
  if (take('(day\\s+after\\s+tomorrow|(?:sa\\s+)?makalawa)')) return { day: addLocalDays(today, 2) };
  if (take('(tomorrow|tmrw?|bukas)')) return { day: addLocalDays(today, 1) };
  if (take('(today|ngayon|mamaya)')) return { day: today };
  if (take('(next\\s+week|sa\\s+susunod\\s+na\\s+linggo)')) return { day: addLocalDays(today, 8 - isoWeekday(today)) };
  if (take('((?:this\\s+)?weekend)')) return { day: addLocalDays(today, Math.max(0, 6 - isoWeekday(today))) };

  const later = take('in\\s+(\\d{1,3})\\s+(days?|weeks?)');
  if (later) return { day: addLocalDays(today, Number(later[2]) * (/^w/i.test(later[3]) ? 7 : 1)) };

  const iso = take('(\\d{4})-(\\d{2})-(\\d{2})');
  if (iso) return valid(Number(iso[2]), Number(iso[3]), Number(iso[4]));

  const monthFirst = take(`(?:on\\s+|sa\\s+)?(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?`);
  if (monthFirst) return upcoming(monthNumber(monthFirst[2]), Number(monthFirst[3]), today);
  const dayFirst = take(`(?:on\\s+|sa\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})`);
  if (dayFirst) return upcoming(monthNumber(dayFirst[3]), Number(dayFirst[2]), today);

  const next = take(`(?:on\\s+)?next\\s+(${DAY_PATTERN})`);
  if (next) {
    const target = DAY_NAMES[next[2].toLowerCase()];
    return { day: addLocalDays(today, 7 - isoWeekday(today) + target) };
  }
  // "sat", "sun" and "linggo" are also ordinary words, so those need "on" or "sa" in front.
  const named = take(`(?:on|sa|this)\\s+(${DAY_PATTERN})`)
    ?? take('(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sunday|lunes|martes|miyerkules|huwebes|biyernes|sabado)');
  if (named) {
    const ahead = (DAY_NAMES[named[2].toLowerCase()] - isoWeekday(today) + 7) % 7;
    return { day: addLocalDays(today, ahead === 0 ? 7 : ahead) };
  }
  return null;
}

// The small words in front of a time go with it, so "Labada bukas ng 7am" becomes "Labada".
const BEFORE_TIME = '(?:(?:at|by|around|ng|nang|mga)\\s+)?';

function takeTime(take: Take): number | null {
  if (take('(?:at\\s+)?(noon|tanghali)')) return 12 * 60;
  const words = Object.keys(SPOKEN_HOURS).join('|');
  const tagalog = take(`(?:ng\\s+|nang\\s+)?alas?[- ]?(\\d{1,2}|${words})(?::(\\d{2}))?(?:\\s+(?:ng|sa)\\s+(umaga|tanghali|hapon|gabi))?`);
  if (tagalog) {
    const hour = SPOKEN_HOURS[tagalog[2].toLowerCase()] ?? Number(tagalog[2]);
    return clock(hour, Number(tagalog[3] ?? 0), partOfDay(tagalog[4]));
  }
  const part = take(`${BEFORE_TIME}(\\d{1,2})(?::(\\d{2}))?\\s+(?:ng|sa|in\\s+the|at)\\s+(umaga|tanghali|hapon|gabi|morning|afternoon|evening|night)`);
  if (part) return clock(Number(part[2]), Number(part[3] ?? 0), partOfDay(part[4]));
  const meridiem = take(`${BEFORE_TIME}(\\d{1,2})(?::(\\d{2}))?\\s?([ap])\\.?m\\.?`);
  if (meridiem) return clock(Number(meridiem[2]), Number(meridiem[3] ?? 0), meridiem[4].toLowerCase() === 'p' ? 'pm' : 'am');
  const wall = take(`${BEFORE_TIME}([01]?\\d|2[0-3]):([0-5]\\d)`);
  if (wall) return Number(wall[2]) * 60 + Number(wall[3]);
  const bare = take('at\\s+(\\d{1,2})');
  if (bare) return clock(Number(bare[2]), 0, null);
  return null;
}

function partOfDay(word: string | undefined): 'am' | 'pm' | null {
  if (!word) return null;
  return /^(umaga|morning)$/i.test(word) ? 'am' : 'pm';
}

// Without AM or PM, 1 to 7 is read as the afternoon and 8 to 11 as the morning.
function clock(hour: number, minute: number, half: 'am' | 'pm' | null): number | null {
  if (hour < 1 || hour > 12 || minute > 59) return null;
  const resolved = half ?? (hour >= 8 && hour <= 11 ? 'am' : 'pm');
  return ((hour % 12) + (resolved === 'pm' ? 12 : 0)) * 60 + minute;
}

function monthNumber(name: string): number {
  return MONTH_NAMES.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

function valid(year: number, month: number, day: number): { day: Date } | null {
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? { day: date } : null;
}

function upcoming(month: number, day: number, today: Date): { day: Date } | null {
  const here = valid(today.getFullYear(), month, day);
  if (here && here.day.getTime() >= today.getTime()) return here;
  return valid(today.getFullYear() + 1, month, day);
}

function matchList(line: string, lists: readonly { id: string; name: string }[]) {
  const match = /(?:^|\s)#([^\s#]+)/.exec(line);
  if (!match) return null;
  const wanted = match[1].toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (!wanted) return null;
  const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const list = lists.find((item) => plain(item.name) === wanted) ?? lists.find((item) => plain(item.name).startsWith(wanted));
  return list ? { list, text: match[0] } : null;
}
