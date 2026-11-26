import { describe, expect, it } from 'vitest';
import {
  answer,
  answerCard,
  counts,
  DAY_MS,
  dueWords,
  fromLastBox,
  isDue,
  isRecord,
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

  it('tells a correct answer from the last box', () => {
    expect(fromLastBox({ box: LAST_BOX, due: 0 })).toBe(true);
    expect(fromLastBox({ box: LAST_BOX - 1, due: 0 })).toBe(false);
    expect(fromLastBox(undefined)).toBe(false);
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
