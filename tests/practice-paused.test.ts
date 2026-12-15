import { beforeEach, describe, expect, it } from 'vitest';
import { forgetPaused, keepPaused, KEEP_MS, pausedRun, progressOf, type PausedRun } from '../src/practice/paused';

const run = (queue: string[], answered: string[], at = 1000): PausedRun => ({
  session: { queue, answered, missed: [], shown: answered.length, log: answered.map((item) => ({ item, correct: true })) },
  source: 'any',
  from: 'menu',
  levels: [],
  shownSteps: [],
  firstSteps: [],
  before: null,
  at,
});

describe('a practice session left halfway (R16 P1)', () => {
  beforeEach(() => localStorage.clear());

  it('is kept per language and offered while it has cards to come and is recent', () => {
    keepPaused('es', run(['b', 'c'], ['a']));
    expect(pausedRun('es', 2000)?.session.queue).toEqual(['b', 'c']);
    expect(pausedRun('fr', 2000)).toBeNull();
    expect(pausedRun('es', 1000 + KEEP_MS + 1)).toBeNull();
  });

  it('is not offered once finished or forgotten', () => {
    keepPaused('es', run([], ['a', 'b']));
    expect(pausedRun('es', 2000)).toBeNull();
    keepPaused('es', run(['b'], ['a']));
    forgetPaused('es');
    expect(pausedRun('es', 2000)).toBeNull();
  });

  it('counts the items done out of all, a missed item coming back counted once', () => {
    expect(progressOf(run(['b', 'c', 'a'], ['a']))).toEqual({ done: 1, total: 3 });
  });
});
