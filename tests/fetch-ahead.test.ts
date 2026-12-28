// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  connectionKnowledge,
  createFetchAhead,
  fetchAheadAllowed,
  type FetchAheadConditions,
  type FetchAheadOptions,
  type LookupOutcome,
} from '../src/dictionary/fetch-ahead';

/** A clock whose time moves only when told; timers run in order as it passes them. */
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
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].run();
        await settle();
      }
      now = end;
      await settle();
    },
  };
}

/** Let promise callbacks run. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

/** A page of words, a cache, and lookups that answer when the test says. */
function setup(words: string[], options: Partial<FetchAheadOptions> = {}, { cached = [] as string[], requestsPerLookup = 1, after = [] as string[] } = {}) {
  const clock = fakeClock();
  const conditions: FetchAheadConditions = { allowed: true, online: true, hidden: false, saveData: false, foreground: false };
  const cache = new Set(cached);
  const started: string[] = [];
  const pending = new Map<string, { answer: (o: LookupOutcome) => void; signal: AbortSignal }>();
  let onScreen = [...words];
  let afterScreen = [...after];
  const fetchAhead = createFetchAhead(
    {
      clock,
      words: () => onScreen,
      wordsAfter: () => afterScreen,
      isCached: async (word) => cache.has(word),
      lookup: (word, signal, onRequest) => {
        started.push(word);
        for (let i = 0; i < requestsPerLookup; i++) onRequest();
        return new Promise<LookupOutcome>((resolve) => {
          pending.set(word, {
            answer: (outcome) => {
              pending.delete(word);
              if (outcome === 'found') cache.add(word);
              resolve(outcome);
            },
            signal,
          });
        });
      },
      conditions: () => conditions,
    },
    options,
  );
  return {
    clock,
    conditions,
    fetchAhead,
    started,
    pending,
    setWords: (next: string[]) => (onScreen = next),
    setAfter: (next: string[]) => (afterScreen = next),
    async answerAll(outcome: LookupOutcome = 'found') {
      for (const p of [...pending.values()]) p.answer(outcome);
      await settle();
    },
  };
}

const WORDS = Array.from({ length: 20 }, (_, i) => `w${i}`);

describe('fetch-ahead', () => {
  it('starts only after the page has been still for 1.5 s, in reading order, two at a time', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1400);
    expect(t.started).toEqual([]);
    await t.clock.advance(100);
    expect(t.started).toEqual(['w0', 'w1']);
    expect(t.fetchAhead.stats().running).toBe(2);
    t.pending.get('w0')!.answer('found');
    await settle();
    expect(t.started).toEqual(['w0', 'w1', 'w2']);
    expect(t.fetchAhead.stats().peak).toBe(2);
  });

  it('never runs more than two lookups at once over a whole page', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    for (let i = 0; i < 10; i++) {
      expect(t.fetchAhead.stats().running).toBeLessThanOrEqual(2);
      await t.answerAll();
    }
    expect(t.fetchAhead.stats().peak).toBe(2);
  });

  it('looks up the words the reader marked first, two at a time, also when the page has had its share', async () => {
    const t = setup(WORDS, { perPage: 2 });
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    await t.answerAll();
    expect(t.started).toEqual(['w0', 'w1']);
    for (const word of ['m1', 'm2', 'm3', 'w0']) t.fetchAhead.marked(word);
    await settle();
    expect(t.started.slice(2)).toEqual(['m1', 'm2']);
    await t.answerAll();
    await t.answerAll();
    expect(t.started.slice(2)).toEqual(['m1', 'm2', 'm3']);
    expect(t.fetchAhead.stats().peak).toBe(2);
  });

  it('keeps a marked word in the line while the page moves, another chapter is opened or the reader looks a word up', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    t.fetchAhead.marked('m');
    t.fetchAhead.chapterChanged();
    await t.clock.advance(300);
    expect(t.started[0]).toBe('m');
    t.conditions.foreground = true;
    t.fetchAhead.check();
    expect(t.pending.get('m')!.signal.aborted).toBe(true);
    t.conditions.foreground = false;
    t.fetchAhead.check();
    await settle();
    expect(t.started.filter((word) => word === 'm')).toHaveLength(2);
  });

  it('skips cached words and words already missed this session', async () => {
    const t = setup(['a', 'b', 'c', 'd'], {}, { cached: ['a', 'c'] });
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    expect(t.started).toEqual(['b', 'd']);
    t.pending.get('b')!.answer('missing');
    t.pending.get('d')!.answer('found');
    await settle();
    // Back on the same words later: nothing is asked again.
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    expect(t.started).toEqual(['b', 'd']);
  });

  it('pauses while the reader scrolls, and starts again 1.5 s after the last movement', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1000);
    t.fetchAhead.moved();
    await t.clock.advance(1000);
    t.fetchAhead.moved();
    await t.clock.advance(1000);
    expect(t.started).toEqual([]);
    await t.clock.advance(500);
    expect(t.started).toEqual(['w0', 'w1']);
    // A scroll while two run: they finish, nothing new starts until still again.
    t.fetchAhead.moved();
    await t.answerAll();
    expect(t.started).toEqual(['w0', 'w1']);
    await t.clock.advance(1500);
    expect(t.started).toEqual(['w0', 'w1', 'w2', 'w3']);
  });

  it('gives way to the reader\'s own lookup: cancels its lookups and starts none while it runs', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    const first = t.pending.get('w0')!;
    t.conditions.foreground = true;
    t.fetchAhead.check();
    await settle();
    expect(first.signal.aborted).toBe(true);
    expect(t.fetchAhead.stats().running).toBe(0);
    await t.clock.advance(5000);
    expect(t.started).toEqual(['w0', 'w1']);
    t.conditions.foreground = false;
    t.fetchAhead.check();
    await settle();
    // The cancelled words are taken up again.
    expect(t.started).toEqual(['w0', 'w1', 'w0', 'w1']);
  });

  it('starts nothing while the tab is hidden, offline, with data saver on, or when the setting does not allow it', async () => {
    for (const blocked of ['hidden', 'online', 'saveData', 'allowed'] as const) {
      const t = setup(WORDS);
      if (blocked === 'online' || blocked === 'allowed') t.conditions[blocked] = false;
      else t.conditions[blocked] = true;
      t.fetchAhead.moved();
      await t.clock.advance(10_000);
      expect(t.started, blocked).toEqual([]);
      if (blocked === 'online' || blocked === 'allowed') t.conditions[blocked] = true;
      else t.conditions[blocked] = false;
      t.fetchAhead.check();
      await settle();
      expect(t.started, blocked).toEqual(['w0', 'w1']);
    }
  });

  it('cancels its lookups on a chapter change and starts the new chapter\'s words 0.3 s after it opens', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    const running = [...t.pending.values()];
    t.setWords(['x0', 'x1', 'x2']);
    t.fetchAhead.chapterChanged();
    await settle();
    expect(running.every((p) => p.signal.aborted)).toBe(true);
    await t.clock.advance(299);
    expect(t.started).toEqual(['w0', 'w1']);
    await t.clock.advance(1);
    expect(t.started).toEqual(['w0', 'w1', 'x0', 'x1']);
  });

  it('looks up the words after the screen (the next chapter\'s first) in turn with the screen\'s, at most 10 per page', async () => {
    const after = Array.from({ length: 15 }, (_, i) => `n${i}`);
    const t = setup(['a', 'b', 'c'], {}, { after });
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    expect(t.started).toEqual(['a', 'n0']);
    await t.answerAll();
    expect(t.started).toEqual(['a', 'n0', 'b', 'n1']);
    for (let i = 0; i < 10; i++) await t.answerAll();
    expect(t.started).toEqual(['a', 'n0', 'b', 'n1', 'c', ...after.slice(2, 10)]);
    expect(t.fetchAhead.stats().peak).toBe(2);
  });

  it('keeps the next chapter\'s lookups running when that chapter opens, and goes on with its other words', async () => {
    const t = setup(['a'], {}, { cached: ['a'], after: ['n0', 'n1', 'n2'] });
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    expect(t.started).toEqual(['n0', 'n1']);
    const running = [...t.pending.values()];
    t.setWords(['n0', 'n1', 'n2', 'n3']);
    t.setAfter([]);
    t.fetchAhead.chapterChanged();
    await t.clock.advance(300);
    expect(running.some((p) => p.signal.aborted)).toBe(false);
    expect(t.started).toEqual(['n0', 'n1']);
    await t.answerAll();
    expect(t.started).toEqual(['n0', 'n1', 'n2', 'n3']);
  });

  it('looks up at most 12 words per page', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    for (let i = 0; i < 12; i++) await t.answerAll();
    expect(t.started).toHaveLength(12);
    // A new page (after a scroll) has its own 12.
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    for (let i = 0; i < 12; i++) await t.answerAll();
    expect(t.started).toHaveLength(20);
  });

  it('stops at 300 requests in an hour, and goes on once the hour has passed', async () => {
    const many = Array.from({ length: 400 }, (_, i) => `m${i}`);
    const t = setup(many, { perPage: 1000 }, { requestsPerLookup: 3 });
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    for (let i = 0; i < 200; i++) await t.answerAll();
    // A lookup that is running when the count is reached may add its requests beyond it; here each sends its three at once.
    expect(t.fetchAhead.stats().requests).toBe(300);
    expect(t.started.length).toBe(100);
    t.fetchAhead.moved();
    await t.clock.advance(60_000);
    expect(t.started.length).toBe(100);
    // Before 10 Dec 2026 it stopped for the rest of the session: after an hour of reading, every word waited.
    await t.clock.advance(3_600_000);
    for (let i = 0; i < 5; i++) await t.answerAll();
    expect(t.started.length).toBeGreaterThan(100);
  });

  it('pauses 60 s after a failed lookup (no connection, or too many requests)', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    t.pending.get('w0')!.answer('failed');
    t.pending.get('w1')!.answer('found');
    await settle();
    expect(t.started).toEqual(['w0', 'w1']);
    await t.clock.advance(59_999);
    expect(t.started).toEqual(['w0', 'w1']);
    await t.clock.advance(1);
    // The failed word is tried again.
    expect(t.started).toEqual(['w0', 'w1', 'w0', 'w2']);
  });

  it('picks up words marked after the page settled when asked to check again', async () => {
    const t = setup(['a']);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    await t.answerAll();
    expect(t.started).toEqual(['a']);
    t.setWords(['a', 'b', 'c']);
    t.fetchAhead.check();
    await settle();
    expect(t.started).toEqual(['a', 'b', 'c']);
  });

  it('does nothing after stop', async () => {
    const t = setup(WORDS);
    t.fetchAhead.moved();
    await t.clock.advance(1500);
    const running = [...t.pending.values()];
    t.fetchAhead.stop();
    expect(running.every((p) => p.signal.aborted)).toBe(true);
    t.fetchAhead.moved();
    await t.clock.advance(5000);
    expect(t.started).toEqual(['w0', 'w1']);
  });
});

describe('the "Look up words in advance" setting', () => {
  it('Off never, Always always', () => {
    expect(fetchAheadAllowed('off', { type: 'wifi' })).toBe(false);
    expect(fetchAheadAllowed('always', { type: 'cellular' })).toBe(true);
  });

  it('On Wi-Fi follows the kind of connection where the browser gives it', () => {
    expect(fetchAheadAllowed('wifi', { type: 'wifi' })).toBe(true);
    expect(fetchAheadAllowed('wifi', { type: 'ethernet' })).toBe(true);
    expect(fetchAheadAllowed('wifi', { type: 'cellular', effectiveType: '4g' })).toBe(false);
  });

  it('On Wi-Fi follows the speed where only that is given, and is Always where nothing is', () => {
    expect(connectionKnowledge({ effectiveType: '4g' })).toBe('speed');
    expect(fetchAheadAllowed('wifi', { effectiveType: '4g' })).toBe(true);
    expect(fetchAheadAllowed('wifi', { effectiveType: '3g' })).toBe(false);
    expect(connectionKnowledge(undefined)).toBe('none');
    expect(connectionKnowledge({ type: 'unknown' })).toBe('none');
    expect(fetchAheadAllowed('wifi', undefined)).toBe(true);
  });
});

/**
 * The request budget Wikimedia sees from one reader (safety epic, S16): an
 * hour of steady reading, a new page every minute, each page 40 words of
 * which half are common words seen before, every lookup costing two
 * requests (the worst case: a search, then the entry), one word in five
 * without an entry.
 */
describe('an hour of reading', () => {
  const HOUR_BUDGET = 300;
  const pageWords = (page: number) => [
    ...Array.from({ length: 20 }, (_, i) => `new${page}-${i}`),
    ...Array.from({ length: 20 }, (_, i) => `common${(page * 7 + i) % 60}`),
  ];

  async function readForAnHour(allowed: boolean) {
    const t = setup([], {}, { requestsPerLookup: 2 });
    t.conditions.allowed = allowed;
    for (let minute = 0; minute < 60; minute++) {
      t.setWords(pageWords(minute));
      t.fetchAhead.moved();
      for (let second = 0; second < 60; second++) {
        await t.clock.advance(1000);
        for (const [word, p] of [...t.pending]) p.answer(word.endsWith('-4') ? 'missing' : 'found');
        await settle();
      }
    }
    return t;
  }

  it(`sends at most ${HOUR_BUDGET} requests and asks for no word twice`, async () => {
    const t = await readForAnHour(true);
    expect(t.fetchAhead.stats().requests).toBeLessThanOrEqual(HOUR_BUDGET);
    expect(t.fetchAhead.stats().requests).toBeGreaterThan(0);
    expect(new Set(t.started).size).toBe(t.started.length);
  });

  it('sends nothing when fetch-ahead is off', async () => {
    const t = await readForAnHour(false);
    expect(t.started).toEqual([]);
  });
});
