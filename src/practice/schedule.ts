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
}

/** Whether a stored value is a record. */
export function isRecord(value: unknown): value is PracticeRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    Number.isInteger(r.box) &&
    (r.box as number) >= 0 &&
    (r.box as number) <= LAST_BOX &&
    Number.isFinite(r.due) &&
    (r.missed === undefined || r.missed === true)
  );
}

/** The record after an answer; `record` is undefined for a word never practised. */
export function answer(record: PracticeRecord | undefined, correct: boolean, now: number): PracticeRecord {
  if (!correct) return { box: 0, due: now, missed: true };
  const box = Math.min(LAST_BOX, (record?.box ?? 0) + 1);
  return { box, due: now + INTERVAL_DAYS[box - 1]! * DAY_MS };
}

/** Whether a correct answer to this word comes from the last box (the setting that marks words known uses it). */
export function fromLastBox(record: PracticeRecord | undefined): boolean {
  return record?.box === LAST_BOX;
}

/** Whether the word is due: never practised, or its time has come. */
export function isDue(record: PracticeRecord | undefined, now: number): boolean {
  return record === undefined || record.due <= now;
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

// ─── A session ───────────────────────────────────────────────────────

/** How many cards later a missed word comes again in the same session. */
export const RETURN_AFTER = 3;

export interface Session {
  /** The cards still to come, the current one first. */
  queue: string[];
  /** Words answered at least once in this session (only the first answer counts for the schedule). */
  answered: string[];
  /** Words whose first answer was "did not know". */
  missed: string[];
  /** Cards shown and answered or skipped, repeats included. */
  shown: number;
}

export function startSession(words: readonly string[], size: number): Session {
  return { queue: words.slice(0, Math.max(0, size)), answered: [], missed: [], shown: 0 };
}

/** Whether this answer to the current card is the word's first in the session (and so changes its record). */
export function counts(session: Session): boolean {
  const word = session.queue[0];
  return word !== undefined && !session.answered.includes(word);
}

/** The session after an answer to the current card: a missed card comes again RETURN_AFTER cards later, or last. */
export function answerCard(session: Session, correct: boolean): Session {
  const [word, ...rest] = session.queue;
  if (word === undefined) return session;
  const first = !session.answered.includes(word);
  const queue = correct ? rest : [...rest.slice(0, RETURN_AFTER), word, ...rest.slice(RETURN_AFTER)];
  return {
    queue,
    answered: first ? [...session.answered, word] : session.answered,
    missed: first && !correct ? [...session.missed, word] : session.missed,
    shown: session.shown + 1,
  };
}

/** The session without the current card, which is not answered (no definition could be shown). */
export function skipCard(session: Session): Session {
  return { ...session, queue: session.queue.slice(1), shown: session.shown + 1 };
}
