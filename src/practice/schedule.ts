/**
 * When a saved word comes back in practice: Leitner boxes. A word starts in
 * box 0. A correct answer moves it one box on, to at most box 5, and makes it
 * due again after 1, 3, 7, 16 or 35 days (the interval of its new box). A
 * missed word goes back to box 0, is due at once and is marked missed, so the
 * next session brings it first.
 *
 * Only a word's first answer in a session counts here. A missed word comes
 * again later in the same session (see Session), but answering it then does
 * not move it on: it stays missed for the next session.
 *
 * Pure: time is passed in (milliseconds since 1970), nothing is stored here.
 */

import { isSameDay } from '../days';
import { KNOWN } from '../types';
import { isStep, type Step } from './steps';

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Days until a word in box 1 to 5 is due again; box 0 is due at once. */
export const INTERVAL_DAYS = [1, 3, 7, 16, 35] as const;
export const LAST_BOX = INTERVAL_DAYS.length;

export interface PracticeRecord {
  /** 0 (first box) to LAST_BOX. */
  box: number;
  /** When the word is due, in milliseconds since 1970. */
  due: number;
  /** The last answer that counted was "did not know". */
  missed?: true;
  /** The word's step (steps.ts), and the level it was at when it got that step; absent in records kept before steps. */
  step?: Step;
  level?: number;
  /** How many sessions in a row the word has passed Say it in; absent when none. */
  passes?: number;
  /**
   * The word's last first answers in a session, oldest first, at most HISTORY_LENGTH: "r" right, "m" missed (R21 D).
   * Drawn as dots on its word page, and how "Words you often miss" finds it. Absent in records kept before.
   */
  answers?: string;
  /**
   * Produce's last answers per form of the word asked for ("hablaba": "rm"), at most four each, and the form asked
   * last (form-rotation.ts). Absent before a Produce card asked for a form.
   */
  forms?: Record<string, string>;
  lastForm?: string;
  /** When the word was practised for the first time (new-words.ts counts those of today). Absent in records kept before. */
  first?: number;
  /**
   * The last answer was given because a list holds the word, not because of its level, which Practice does not ask by
   * itself (Unknown, or Known as the reader marked it): the word comes back only from its lists.
   */
  listed?: true;
  /** When the last answer was a right one given before the word was due: `box` and `due` tell only of the one before it. */
  early?: number;
}

/** How many of a word's last answers its record keeps. */
export const HISTORY_LENGTH = 8;
/** How many misses among its last answers make a word one the reader often misses. */
export const OFTEN_MISSED = 2;

/**
 * How many on-time passes of Say it in a row a word needs before the end screen offers Known: a recall after a real
 * gap shows memory, not a lucky guess (Ane, 3 Dec, as in Anki).
 */
export const PASSES_FOR_KNOWN = 3;

/** Whether a stored value is a record. */
export function isRecord(value: unknown): value is PracticeRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    Number.isInteger(r.box) &&
    (r.box as number) >= 0 &&
    (r.box as number) <= LAST_BOX &&
    Number.isFinite(r.due) &&
    (r.missed === undefined || r.missed === true) &&
    (r.step === undefined || isStep(r.step)) &&
    (r.level === undefined || Number.isInteger(r.level)) &&
    (r.passes === undefined || (Number.isInteger(r.passes) && (r.passes as number) > 0)) &&
    (r.answers === undefined || (typeof r.answers === 'string' && /^[rm]{1,8}$/u.test(r.answers))) &&
    (r.forms === undefined ||
      (typeof r.forms === 'object' && r.forms !== null && !Array.isArray(r.forms) && Object.values(r.forms).every((a) => typeof a === 'string' && /^[rm]{1,4}$/u.test(a)))) &&
    (r.lastForm === undefined || typeof r.lastForm === 'string') &&
    (r.first === undefined || Number.isFinite(r.first)) &&
    (r.listed === undefined || r.listed === true) &&
    (r.early === undefined || Number.isFinite(r.early))
  );
}

/** When the word was last answered, as far as its record says: a correct answer is due one box-interval later, a miss is due at once. */
export function reviewedAt(record: PracticeRecord): number {
  if (record.early !== undefined) return record.early;
  return record.box === 0 ? record.due : record.due - INTERVAL_DAYS[record.box - 1]! * DAY_MS;
}

/** The record after an answer; `record` is undefined for a word never practised. */
export function answer(record: PracticeRecord | undefined, correct: boolean, now: number): PracticeRecord {
  if (!correct) return { box: 0, due: now, missed: true };
  const box = Math.min(LAST_BOX, (record?.box ?? 0) + 1);
  return { box, due: now + INTERVAL_DAYS[box - 1]! * DAY_MS };
}

/** The furthest ahead a word can be due: the longest interval, and a day for a clock that was a little ahead. */
const LONGEST_WAIT_MS = (INTERVAL_DAYS[LAST_BOX - 1]! + 1) * DAY_MS;

/**
 * Whether the word's time has not come yet. A time further off than any interval was written while the device's clock
 * was wrong (a year ahead, say): the word would not be asked again for that long, so it counts as due now.
 */
export function isWaiting(record: PracticeRecord, now: number): boolean {
  return record.due > now && record.due <= now + LONGEST_WAIT_MS;
}

/** Whether a right answer comes before the word's gap has run out: it practised the word, but proves no memory yet. */
export function isEarly(record: PracticeRecord | undefined, now: number): boolean {
  return record !== undefined && !record.missed && isWaiting(record, now);
}

/**
 * The record after an answer, with the step the answer moved the word to and the level the word is at now.
 * `passed`: a right answer at Say it. As in Anki, a right answer before the word is due (a warm-up, say) moves its
 * step but neither its box nor its due time, and an early pass doesn't count toward Known; an on-time pass adds to
 * the passes in a row, and any miss ends the run.
 */
export function answerAtStep(record: PracticeRecord | undefined, correct: boolean, now: number, next: Step, level: number, passed = false): PracticeRecord {
  const answers = `${record?.answers ?? ''}${correct ? 'r' : 'm'}`.slice(-HISTORY_LENGTH);
  if (correct && isEarly(record, now)) return { ...record!, step: next, level, answers, early: now };
  // Produce's forms (form-rotation.ts) outlast a miss, which starts the rest of the record afresh.
  const forms = record?.forms ? { forms: record.forms, ...(record.lastForm !== undefined && { lastForm: record.lastForm }) } : {};
  const first = record === undefined ? now : record.first;
  const after: PracticeRecord = { ...answer(record, correct, now), step: next, level, answers, ...forms, ...(first !== undefined && { first }) };
  return passed ? { ...after, passes: (record?.passes ?? 0) + 1 } : after;
}

/** Whether Practice made the word Known, so that it keeps asking it, at long gaps; a word the reader marked Known is never asked but from a list. */
export function madeKnownByPractice(level: number, record: PracticeRecord | undefined): boolean {
  return level === KNOWN && record?.level === KNOWN && !record.listed;
}

/** `record` with the mark that only a list asked for the word, or without it. */
export function askedByList(record: PracticeRecord, byList: boolean): PracticeRecord {
  const { listed: _before, ...rest } = record;
  return byList ? { ...rest, listed: true } : rest;
}

/** How many of the word's last answers were misses; a record kept before answers were kept counts its last miss. */
export function missCount(record: PracticeRecord | undefined): number {
  if (record?.answers === undefined) return record?.missed ? 1 : 0;
  return [...record.answers].filter((a) => a === 'm').length;
}

/**
 * The words among `words` the reader often misses (R21 D, "Words you often miss"): OFTEN_MISSED or more misses among
 * their last answers, whether due or not; the most missed first, then the ones missed last, then in the order given.
 */
export function oftenMissed(words: readonly string[], records: Readonly<Record<string, PracticeRecord>>): string[] {
  const get = (word: string) => (Object.hasOwn(records, word) ? records[word] : undefined);
  const found = words.filter((word) => missCount(get(word)) >= OFTEN_MISSED);
  const lastMiss = (word: string) => (get(word)?.answers ?? '').lastIndexOf('m') - (get(word)?.answers ?? '').length;
  return found.sort((a, b) => missCount(get(b)) - missCount(get(a)) || lastMiss(b) - lastMiss(a));
}

/** Whether the word has passed Say it on time, over growing gaps, often enough for the end screen to offer Known. */
export function readyForKnown(record: PracticeRecord | undefined): boolean {
  return (record?.passes ?? 0) >= PASSES_FOR_KNOWN;
}

/** Whether the word's last answer, given on the same day as `now`, was right (FS4). */
export function knownToday(record: PracticeRecord | undefined, now: number): boolean {
  if (record === undefined || record.missed || record.box === 0) return false;
  return isSameDay(reviewedAt(record), now);
}

/** Whether the word's last answer, right or missed, was given on the same day as `now` (R21 D, "Done for today"). */
export function answeredToday(record: PracticeRecord | undefined, now: number): boolean {
  return record !== undefined && isSameDay(reviewedAt(record), now);
}

/** Whether the word is due: never practised, or its time has come. */
export function isDue(record: PracticeRecord | undefined, now: number): boolean {
  return record === undefined || !isWaiting(record, now);
}

/**
 * The due words among `words`, in the order a session takes them: missed
 * words first (the earliest missed first), then words due again (the
 * longest due first), then words never practised, in the order given.
 */
export function dueWords(words: readonly string[], records: Readonly<Record<string, PracticeRecord>>, now: number): string[] {
  const get = (word: string) => (Object.hasOwn(records, word) ? records[word] : undefined);
  const due = words.filter((word) => isDue(get(word), now));
  const rank = (word: string) => {
    const r = get(word);
    return r === undefined ? 2 : r.missed ? 0 : 1;
  };
  // Array.prototype.sort is stable: words of equal rank and time keep the order given.
  return due.sort((a, b) => rank(a) - rank(b) || (get(a)?.due ?? 0) - (get(b)?.due ?? 0));
}

/**
 * Rule 9 (docs/numbers.md, R22 lucia-1, graham-4): a word is due when it was practised before and its time has come,
 * or it was missed. A word never practised is not due: it has no card yet ("All due" offered 599 words when 101 cards
 * were due, and 949 when 600 cards existed).
 */
export function isDueAgain(record: PracticeRecord | undefined, now: number): boolean {
  return record !== undefined && !isWaiting(record, now);
}

/**
 * `items` split by rule 9: the due ones, the missed first, then the longest due; and those never practised, in the
 * order given, which come after them. The one source of Practice's "101 words are due. 450 more you have not practised
 * yet.", of what "All due" takes, and of "Practise 5 more" (due ones only).
 */
export function dueParts<T>(items: readonly T[], recordOf: (item: T) => PracticeRecord | undefined, now: number): { due: T[]; fresh: T[] } {
  const due: T[] = [];
  const fresh: T[] = [];
  for (const item of items) {
    const record = recordOf(item);
    if (record === undefined) fresh.push(item);
    else if (isDueAgain(record, now)) due.push(item);
  }
  // Array.prototype.sort is stable: items of equal rank and time keep the order given.
  const rank = (item: T) => (recordOf(item)!.missed ? 0 : 1);
  due.sort((a, b) => rank(a) - rank(b) || recordOf(a)!.due - recordOf(b)!.due);
  return { due, fresh };
}

/** A word's record in `records`, or undefined (never one inherited from Object). */
export const recordIn =
  (records: Readonly<Record<string, PracticeRecord>>) =>
  (word: string): PracticeRecord | undefined =>
    Object.hasOwn(records, word) ? records[word] : undefined;

// ─── A session ───────────────────────────────────────────────────────

/** How many cards later a missed word comes again in the same session. */
export const RETURN_AFTER = 3;
/** How many times at most a missed word comes again in one session. */
export const MAX_RETURNS = 2;

export interface Session {
  /** The cards still to come, the current one first. */
  queue: string[];
  /** Words answered at least once in this session (only the first answer counts for the schedule). */
  answered: string[];
  /** Words whose first answer was "did not know". */
  missed: string[];
  /** Cards shown and answered or skipped, repeats included. */
  shown: number;
  /** The cards answered, in order, repeats included, and whether each answer was right. */
  log: { item: string; correct: boolean }[];
}

export function startSession(words: readonly string[], size: number): Session {
  return { queue: words.slice(0, Math.max(0, size)), answered: [], missed: [], shown: 0, log: [] };
}

/** Whether this answer to the current card is the word's first in the session (and so changes its record). */
export function counts(session: Session): boolean {
  const word = session.queue[0];
  return word !== undefined && !session.answered.includes(word);
}

/** Whether a card comes again later in the session (it was missed before, and is queued again). */
export function isReturn(session: Session, index: number): boolean {
  const item = session.queue[index];
  return item !== undefined && (session.log.some((entry) => entry.item === item) || session.queue.slice(0, index).includes(item));
}

/**
 * The session after an answer to the current card: a missed card comes again RETURN_AFTER cards later, or
 * last, at most MAX_RETURNS times.
 */
export function answerCard(session: Session, correct: boolean): Session {
  const [word, ...rest] = session.queue;
  if (word === undefined) return session;
  const first = !session.answered.includes(word);
  const returns = session.log.filter((entry) => entry.item === word).length;
  const again = !correct && returns < MAX_RETURNS;
  const queue = again ? [...rest.slice(0, RETURN_AFTER), word, ...rest.slice(RETURN_AFTER)] : rest;
  return {
    queue,
    answered: first ? [...session.answered, word] : session.answered,
    missed: first && !correct ? [...session.missed, word] : session.missed,
    shown: session.shown + 1,
    log: [...session.log, { item: word, correct }],
  };
}

/** The session without the current card, which is not answered (no definition could be shown). */
export function skipCard(session: Session): Session {
  return { ...session, queue: session.queue.slice(1), shown: session.shown + 1 };
}
