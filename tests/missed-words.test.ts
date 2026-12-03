import { beforeEach, describe, expect, it } from 'vitest';
import { FORGET_AFTER_MS, MISSED_MAX, MISSED_WORDS_KEY, forgetMissesInMemory, missedLately, rememberMissed } from '../src/dictionary/missed-words';

const DAY = 24 * 60 * 60 * 1000;

describe('words fetch-ahead found no entry for', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetMissesInMemory();
  });

  it('are not asked for again, also after a new start', () => {
    rememberMissed('es\nMarta', 0);
    forgetMissesInMemory();
    expect(missedLately('es\nMarta', 1 * DAY)).toBe(true);
    expect(missedLately('es\ncasa', 1 * DAY)).toBe(false);
  });

  it('are asked for once more after 30 days, since Wiktionary grows', () => {
    rememberMissed('es\nMarta', 0);
    expect(missedLately('es\nMarta', FORGET_AFTER_MS - 1)).toBe(true);
    expect(missedLately('es\nMarta', FORGET_AFTER_MS)).toBe(false);
  });

  it(`keep at most a set number (${MISSED_MAX} in the app), dropping the oldest`, () => {
    const max = 5;
    for (let i = 0; i <= max; i++) rememberMissed(`es\nw${i}`, i, max);
    const kept = JSON.parse(localStorage.getItem(MISSED_WORDS_KEY)!) as Record<string, number>;
    expect(Object.keys(kept)).toHaveLength(max);
    expect(missedLately('es\nw0', max)).toBe(false);
    expect(missedLately(`es\nw${max}`, max)).toBe(true);
  });

  it('treat a damaged list as empty', () => {
    localStorage.setItem(MISSED_WORDS_KEY, 'not json');
    expect(missedLately('es\nMarta')).toBe(false);
  });
});
