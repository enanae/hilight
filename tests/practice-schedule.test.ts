// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  answer,
  answerAtStep, answeredToday, knownToday,
  answerCard,
  readyForKnown,
  counts,
  DAY_MS,
  dueWords,
  MAX_RETURNS,
  answerCard as answerOne,
  isDue,
  isEarly,
  isRecord,
  missCount,
  oftenMissed,
  LAST_BOX,
  RETURN_AFTER,
  skipCard,
  startSession,
  type PracticeRecord,
} from '../src/practice/schedule';

const NOW = Date.UTC(2026, 10, 26, 9);

describe('answer', () => {
  it('moves a correct word one box on, due after 1, 3, 7, 16 and 35 days', () => {
    let record: PracticeRecord | undefined;
    const days: number[] = [];
    let now = NOW;
    for (let i = 0; i < 6; i++) {
      record = answer(record, true, now);
      days.push((record.due - now) / DAY_MS);
      now = record.due;
    }
    expect(days).toEqual([1, 3, 7, 16, 35, 35]);
    expect(record!.box).toBe(LAST_BOX);
    expect(record!.missed).toBeUndefined();
  });

  it('sends a missed word back to the first box, due at once and marked missed', () => {
    expect(answer({ box: 4, due: NOW - DAY_MS }, false, NOW)).toEqual({ box: 0, due: NOW, missed: true });
    expect(answer(undefined, false, NOW)).toEqual({ box: 0, due: NOW, missed: true });
  });

  it('clears the missed mark with the next correct answer', () => {
    expect(answer({ box: 0, due: NOW, missed: true }, true, NOW)).toEqual({ box: 1, due: NOW + DAY_MS });
  });

  it('keeps a step and the level it was given at, and validates them', () => {
    expect(isRecord({ box: 1, due: 0, step: 2, level: 3 })).toBe(true);
    expect(isRecord({ box: 1, due: 0, step: 3 })).toBe(true);
    expect(isRecord({ box: 1, due: 0, step: 4 })).toBe(false);
    expect(isRecord({ box: 1, due: 0, level: 1.5 })).toBe(false);
    expect(LAST_BOX).toBe(5);
  });

  it('brings a missed card back at most MAX_RETURNS times in a session', () => {
    let session = startSession(['a', 'b'], 10);
    for (let i = 0; i < MAX_RETURNS + 1; i++) {
      while (session.queue[0] !== 'a') session = answerOne(session, true);
      session = answerOne(session, false);
    }
    expect(session.queue).not.toContain('a');
    expect(session.log.filter((entry) => entry.item === 'a')).toHaveLength(MAX_RETURNS + 1);
  });
});

describe('Known after on-time passes over growing gaps (Anki-style, Ane 3 Dec)', () => {
  it('a right answer before the word is due moves its step, not its box, due time or passes', () => {
    const record: PracticeRecord = { box: 3, due: NOW + 2 * DAY_MS, step: 2, level: 1, passes: 1 };
    expect(answerAtStep(record, true, NOW, 2, 1, true)).toEqual({ ...record, answers: 'r', early: NOW });
    expect(answerAtStep({ box: 1, due: NOW + DAY_MS, step: 0, level: 1 }, true, NOW, 1, 1)).toEqual({ box: 1, due: NOW + DAY_MS, step: 1, level: 1, answers: 'r', early: NOW });
  });

  it('knows a word answered early as answered that day, until it is answered again', () => {
    const early = answerAtStep({ box: 3, due: NOW + 2 * DAY_MS, step: 2, level: 1 }, true, NOW, 2, 1);
    expect([answeredToday(early, NOW), knownToday(early, NOW), answeredToday(early, NOW + DAY_MS)]).toEqual([true, true, false]);
    expect(answerAtStep(early, true, early.due, 2, 1).early).toBeUndefined();
  });

  it('a miss counts at any time, and ends the passes', () => {
    expect(answerAtStep({ box: 3, due: NOW + 2 * DAY_MS, step: 2, level: 1, passes: 2 }, false, NOW, 1, 1)).toEqual({ box: 0, due: NOW, missed: true, step: 1, level: 1, answers: 'm' });
  });

  it('Known is offered after three on-time passes, with gaps of 7, 16 and 35 days after them', () => {
    let record: PracticeRecord | undefined = { box: 2, due: NOW, step: 2, level: 1 };
    let now = NOW;
    const gaps: number[] = [];
    for (let i = 0; i < 3; i++) {
      expect(readyForKnown(record)).toBe(false);
      record = answerAtStep(record, true, now, 2, 1, true);
      gaps.push((record.due - now) / DAY_MS);
      // Practised again the next day, early (a warm-up): it doesn't count.
      expect(answerAtStep(record, true, now + DAY_MS, 2, 1, true)).toEqual({ ...record, answers: `${record.answers}r`, early: now + DAY_MS });
      now = record.due;
    }
    expect(readyForKnown(record)).toBe(true);
    expect(record.passes).toBe(3);
    expect(gaps).toEqual([7, 16, 35]);
  });
});

describe('isDue and dueWords', () => {
  it('counts a word never practised and a word whose time has come as due', () => {
    expect(isDue(undefined, NOW)).toBe(true);
    expect(isDue({ box: 1, due: NOW }, NOW)).toBe(true);
    expect(isDue({ box: 1, due: NOW + 1 }, NOW)).toBe(false);
  });

  it('orders missed words first, then words due again, then new words, and leaves out words not due', () => {
    const records: Record<string, PracticeRecord> = {
      later: { box: 2, due: NOW + DAY_MS },
      dueOld: { box: 2, due: NOW - 5 * DAY_MS },
      dueRecent: { box: 1, due: NOW - DAY_MS },
      missedSecond: { box: 0, due: NOW - 10, missed: true },
      missedFirst: { box: 0, due: NOW - 100, missed: true },
    };
    const words = ['new1', 'later', 'dueRecent', 'missedSecond', 'new2', 'dueOld', 'missedFirst'];
    expect(dueWords(words, records, NOW)).toEqual(['missedFirst', 'missedSecond', 'dueOld', 'dueRecent', 'new1', 'new2']);
  });

  it('does not read inherited properties as records', () => {
    expect(dueWords(['constructor', 'toString'], {}, NOW)).toEqual(['constructor', 'toString']);
  });
});

describe('isRecord', () => {
  it('accepts boxes 0 to 5 with a due time, and nothing else', () => {
    expect(isRecord({ box: 0, due: 1 })).toBe(true);
    expect(isRecord({ box: 5, due: 1, missed: true })).toBe(true);
    expect(isRecord({ box: 6, due: 1 })).toBe(false);
    expect(isRecord({ box: -1, due: 1 })).toBe(false);
    expect(isRecord({ box: 1.5, due: 1 })).toBe(false);
    expect(isRecord({ box: 1, due: 'soon' })).toBe(false);
    expect(isRecord({ box: 1, due: 1, missed: false })).toBe(false);
    expect(isRecord(null)).toBe(false);
  });
});

describe('a session', () => {
  it('takes at most the session size', () => {
    expect(startSession(['a', 'b', 'c'], 2).queue).toEqual(['a', 'b']);
  });

  it('brings a missed card back a few cards later, and last when fewer are left', () => {
    let s = startSession(['a', 'b', 'c', 'd', 'e', 'f'], 20);
    s = answerCard(s, false);
    expect(s.queue).toEqual(['b', 'c', 'd', 'a', 'e', 'f']);
    expect(RETURN_AFTER).toBe(3);
    s = answerCard(answerCard(answerCard(s, true), true), true);
    expect(s.queue).toEqual(['a', 'e', 'f']);
    // The repeat does not count for the schedule.
    expect(counts(s)).toBe(false);
    s = answerCard(s, false);
    expect(s.queue).toEqual(['e', 'f', 'a']);
    expect(s.missed).toEqual(['a']);
  });

  it('ends once every card was answered correctly or skipped', () => {
    let s = startSession(['a', 'b'], 20);
    expect(counts(s)).toBe(true);
    s = answerCard(s, false);
    s = skipCard(s);
    expect(s.queue).toEqual(['a']);
    s = answerCard(s, true);
    expect(s.queue).toEqual([]);
    expect(s.shown).toBe(3);
    expect(s.answered).toEqual(['a']);
    expect(answerCard(s, true)).toBe(s);
  });
});

describe('answer history and words often missed (R21 D)', () => {
  const at = Date.UTC(2026, 11, 9);
  const answerAll = (answers: readonly boolean[]) =>
    answers.reduce<PracticeRecord | undefined>((record, correct, i) => answerAtStep(record, correct, at + i * 40 * DAY_MS, 0, 1), undefined)!;

  it('keeps each first answer, right or missed, the last eight only', () => {
    expect(answerAll([true, false, true]).answers).toBe('rmr');
    expect(answerAll(Array.from({ length: 10 }, (_, i) => i % 2 === 0)).answers).toBe('rmrmrmrm');
    expect(isRecord({ box: 0, due: 0, answers: 'rmx' })).toBe(false);
    expect(isRecord({ box: 0, due: 0, answers: 'rmr' })).toBe(true);
  });

  it('counts a record kept before history by its last miss', () => {
    expect(missCount({ box: 0, due: 0, missed: true })).toBe(1);
    expect(missCount(undefined)).toBe(0);
  });

  it('finds the words missed twice or more lately, the most missed first, due or not', () => {
    const records: Record<string, PracticeRecord> = {
      once: answerAll([false, true]),
      twice: answerAll([false, true, false, true]),
      thrice: answerAll([false, false, true, false]),
      fresh: answerAll([true]),
    };
    expect(oftenMissed(['once', 'twice', 'thrice', 'fresh', 'never'], records)).toEqual(['thrice', 'twice']);
  });
});

describe('due again and never practised (R22 lucia-1)', () => {
  it('counts as due only the words practised before whose time has come', async () => {
    const { dueParts, recordIn } = await import('../src/practice/schedule');
    const records = { a: { box: 1, due: 5 }, b: { box: 0, due: 1, missed: true as const }, c: { box: 2, due: 50 } };
    expect(dueParts(['a', 'b', 'c', 'd', 'constructor'], recordIn(records), 10)).toMatchObject({ due: ['b', 'a'], fresh: ['d', 'constructor'] });
  });
});

describe('a word answered while the clock was wrong', () => {
  const dueIn = (days: number): PracticeRecord => ({ box: LAST_BOX, due: NOW + days * DAY_MS });

  it('is due now when its time is further off than any interval', () => {
    expect(isDue(dueIn(730), NOW)).toBe(true);
    expect(isEarly(dueIn(730), NOW)).toBe(false);
  });

  it('waits its longest interval as before', () => {
    expect(isDue(dueIn(35), NOW)).toBe(false);
    expect(isEarly(dueIn(35), NOW)).toBe(true);
  });
});
