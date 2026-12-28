import { describe, expect, it } from 'vitest';
import { createLookAhead } from '../src/dictionary/look-ahead-queue';
import type { LookupOutcome } from '../src/dictionary/fetch-ahead';
import { CARDS_AHEAD, lookupsAhead, sentencesAhead } from '../src/app/sort-ahead';
import { startLevelCards, startSort, stretchCounts, type Answer, type Sort, type SortItem } from '../src/pile/pile';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A clock whose time moves only when told. */
function fakeClock() {
  let now = 0;
  let id = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  return {
    now: () => now,
    setTimeout(run: () => void, ms: number) {
      timers.set(++id, { at: now + ms, run });
      return id;
    },
    clearTimeout(timer: unknown) {
      timers.delete(timer as number);
    },
    advance(ms: number) {
      now += ms;
      for (const [key, timer] of [...timers]) {
        if (timer.at > now) continue;
        timers.delete(key);
        timer.run();
      }
    },
  };
}

/** A queue whose lookups wait until the test answers them. */
function queue({ cached = [] as string[], may = (): boolean => true } = {}) {
  const clock = fakeClock();
  const asked: string[] = [];
  const answers = new Map<string, (outcome: LookupOutcome) => void>();
  const ahead = createLookAhead({
    clock,
    isCached: async (word) => cached.includes(word),
    lookup: (word) => {
      asked.push(word);
      return new Promise((resolve) => answers.set(word, resolve));
    },
    mayStart: may,
  });
  const answer = async (word: string, outcome: LookupOutcome = 'found') => {
    answers.get(word)!(outcome);
    await settle();
    await settle();
  };
  return { ahead, asked, answer, clock };
}

describe('look-ahead queue', () => {
  it('looks the nearest words up first, two at a time', async () => {
    const { ahead, asked, answer } = queue();
    ahead.want(['a', 'b', 'c', 'd']);
    await settle();
    expect(asked).toEqual(['a', 'b']);
    await answer('a');
    expect(asked).toEqual(['a', 'b', 'c']);
    expect(ahead.stats().peak).toBe(2);
  });

  it('never asks twice, and skips cached words', async () => {
    const { ahead, asked, answer } = queue({ cached: ['b'] });
    ahead.want(['a', 'b', 'c']);
    await settle();
    await answer('a');
    await answer('c');
    ahead.want(['a', 'c', 'd']);
    await settle();
    expect(asked).toEqual(['a', 'c', 'd']);
  });

  it('starts no word that is no longer wanted', async () => {
    const { ahead, asked, answer } = queue();
    ahead.want(['a', 'b', 'c']);
    await settle();
    ahead.want(['x']);
    await answer('a');
    await answer('b');
    expect(asked).toEqual(['a', 'b', 'x']);
  });

  it('waits while the reader’s own lookup runs, and goes on when checked', async () => {
    let may = false;
    const { ahead, asked } = queue({ may: () => may });
    ahead.want(['a', 'b']);
    await settle();
    expect(asked).toEqual([]);
    may = true;
    ahead.check();
    await settle();
    expect(asked).toEqual(['a', 'b']);
  });

  it('pauses after a failed lookup and does not ask for that word again', async () => {
    const { ahead, asked, answer, clock } = queue();
    ahead.want(['a', 'b', 'c']);
    await settle();
    await answer('a', 'failed');
    expect(asked).toEqual(['a', 'b']);
    await answer('b');
    expect(asked).toEqual(['a', 'b']);
    clock.advance(30_000);
    await settle();
    expect(asked).toEqual(['a', 'b', 'c']);
  });
});

const item = (word: string): SortItem => ({ word, met: 1, ahead: 0, looked: 0, sentence: `Una ${word} aquí.`, stretches: stretchCounts([0.1]), readTo: 0.5 });

function passed(words: string[], answers: Answer[], step: Sort['step'] = 'pass'): Sort {
  const sort = startSort('es', 'book', 'coming-up', words.map(item));
  return { ...sort, answers, at: answers.length, step };
}

describe('the words of a sort looked up ahead', () => {
  const wordsAhead = (sort: Sort | null) => lookupsAhead(sort).map(({ word }) => word);

  it('during the pass: the words answered Not sure so far', () => {
    expect(wordsAhead(passed(['casa', 'río', 'sol'], ['unsure', 'know']))).toEqual(['casa']);
  });

  it('at the check: the words to sort next, the first few', () => {
    const words = Array.from({ length: 9 }, (_, i) => `w${i}`);
    expect(wordsAhead(passed(words, words.map(() => 'unsure'), 'check'))).toEqual(words.slice(0, CARDS_AHEAD));
  });

  it('on the cards: the card shown and the next few', () => {
    const words = Array.from({ length: 9 }, (_, i) => `w${i}`);
    const sort = { ...passed(words, words.map(() => 'unsure'), 'cards'), card: 3 };
    expect(wordsAhead(sort)).toEqual(words.slice(3, 3 + CARDS_AHEAD));
    expect(sentencesAhead(sort).map((i) => i.word)).toEqual(['w3', 'w4']);
  });

  it('the words a tap marked: their cards, but no sentences to translate', () => {
    const sort = startLevelCards('es', 'book', ['casa', 'río'].map(item), {});
    expect(wordsAhead(sort)).toEqual(['casa', 'río']);
    expect(sentencesAhead(sort)).toEqual([]);
  });

  it('nothing at the end, or with no sort', () => {
    expect(wordsAhead(passed(['casa'], ['unsure'], 'end'))).toEqual([]);
    expect(wordsAhead(null)).toEqual([]);
  });
});
