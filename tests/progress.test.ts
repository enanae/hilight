/** Stories PG3, PG5, PG6 and PG7: the look-up rate, the levels at a book's first opening, and covers compared. */
import { describe, expect, it } from 'vitest';
import { BOOK_SPAN, bookRates, chapterRates, countOf, rateSaid, roundTwo, wordsPerLookUp } from '../src/diary/look-ups';
import { cleanSitting, withOpened, withRead, type Sitting } from '../src/diary/sittings';
import { lookUpLine } from '../src/app/components/diary/OverTime';
import { daysRead, daysReadSaid, levelsThen } from '../src/diary/then-levels';
import { compareShares, comparisonSaid, shortTitle } from '../src/vocab/compare-books';
import type { Level } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const START = new Date(2026, 8, 4, 20).getTime();

function sitting(at: number, read: number | undefined, looked: number, extra: Partial<Sitting> = {}): Sitting {
  return {
    id: `s${at}`,
    language: 'es',
    book: 'reloj',
    title: 'El reloj de la montaña',
    start: at,
    end: at + 30 * 60 * 1000,
    startSection: 0,
    endSection: 0,
    words: Array.from({ length: looked }, (_, i) => ({ word: `w${at}-${i}`, looked: true as const })),
    ...(read !== undefined && { read }),
    lookUps: looked,
    walked: 0,
    ...extra,
  };
}

describe('the look-up rate (PG3)', () => {
  it('rounds to two significant figures', () => {
    expect(roundTwo(24.6)).toBe(25);
    expect(roundTwo(87.4)).toBe(87);
    expect(roundTwo(254)).toBe(250);
    expect(roundTwo(1234)).toBe(1200);
    expect(roundTwo(4.4)).toBe(4);
    expect(roundTwo(0.5)).toBe(1);
  });

  it('counts words read for each word looked up, sittings without a count of words read left out', () => {
    const count = countOf([sitting(START, 900, 10), sitting(START + DAY, undefined, 50), sitting(START + 2 * DAY, 900, 10)]);
    expect(count).toEqual({ read: 1800, looked: 20, walked: 0 });
    expect(wordsPerLookUp(count)).toBe(90);
  });

  it('says nothing under 1,000 words read, and how many words were read with no look-ups', () => {
    expect(rateSaid({ read: 999, looked: 3, walked: 0 })).toBeNull();
    expect(rateSaid({ read: 1000, looked: 40, walked: 0 })).toEqual({ every: 25 });
    expect(rateSaid({ read: 2412, looked: 0, walked: 0 })).toEqual({ none: 2400 });
  });

  it('gives the words read without a look-up in a rounded number', () => {
    const none = { read: 2412, looked: 0, walked: 0 };
    expect(lookUpLine(none, { read: 1000, looked: 40, walked: 0 }, true)).toBe(
      'Lately in this book you read 2,400 words without looking any up. When you began it, you looked up 1 word in every 25.',
    );
    expect(lookUpLine({ read: 1000, looked: 40, walked: 0 }, none, false)).toBe(
      'In this book you look up about 1 word in every 25 you read. Earlier in this book, you read 2,400 words without looking any up.',
    );
  });

  it('adds words read to a sitting and keeps them through storage', () => {
    const s = withRead(withRead(sitting(START, undefined, 0), 120), 30);
    expect(s.read).toBe(150);
    expect(cleanSitting(JSON.parse(JSON.stringify(s)))?.read).toBe(150);
    expect(cleanSitting({ ...s, read: -4 })?.read).toBeUndefined();
  });
});

describe('only words the reader opened themselves are look-ups (10 Dec)', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => ({ word: `w${i}`, looked: true as const }));

  it('leaves out sittings kept before look-ups and the panel going on were counted apart', () => {
    // Before 10 Dec a word reached by Next was noted as looked up and one reached after a mark was not: such a
    // sitting does not say how often the reader asked for help.
    const old: Sitting = { ...sitting(START, 1600, 0), words: words(20), lookUps: undefined, walked: undefined };
    const count = countOf([old, sitting(START + DAY, 1200, 12)]);
    expect(count).toEqual({ read: 1200, looked: 12, walked: 0 });
  });

  it('says nothing over a span where the panel went on to more words than the reader opened', () => {
    expect(rateSaid({ read: 2000, looked: 20, walked: 21 })).toBeNull();
    expect(rateSaid({ read: 2000, looked: 20, walked: 20 })).toEqual({ every: 100 });
    expect(rateSaid({ read: 2000, looked: 0, walked: 3 })).toBeNull();
  });

  it('counts a word opened by the reader and one gone on to by the panel apart, and keeps both through storage', () => {
    const s = withOpened(withOpened(withOpened(sitting(START, 100, 0), 'reader'), 'panel'), 'panel');
    expect([s.lookUps, s.walked]).toEqual([1, 2]);
    const stored = cleanSitting(JSON.parse(JSON.stringify(s)));
    expect([stored?.lookUps, stored?.walked]).toEqual([1, 2]);
  });

  it('does not start counting halfway through a sitting begun before the counts were kept', () => {
    const old: Sitting = { ...sitting(START, 100, 0), lookUps: undefined, walked: undefined };
    expect(withOpened(old, 'reader')).toBe(old);
    expect(withOpened(old, 'panel')).toBe(old);
  });

  it('a book marked word by word at first and looked up by taps later shows no comparison (Ane, 10 Dec)', () => {
    // Early on most words were reached by the panel going on after a mark; later the reader taps the words.
    const all = [sitting(START, 2000, 25, { walked: 300 }), sitting(START + DAY, 2000, 220, { walked: 10 })];
    const rates = bookRates(all, 'es', 'reloj')!;
    expect(lookUpLine(rates.now, rates.began, rates.fromStart)).toBeNull();
  });
});

describe('the look-up line in the Reading log (PG4)', () => {
  it('says "when you began it" only when the counted sittings start with the book', () => {
    const counted = [sitting(START + DAY, 2000, 80), sitting(START + 2 * DAY, 2000, 20)];
    const fromStart = bookRates(counted, 'es', 'reloj')!;
    expect(lookUpLine(fromStart.now, fromStart.began, fromStart.fromStart)).toBe(
      'In this book you look up about 1 word in every 100 you read. When you began it, you looked up 1 word in every 25.',
    );
    const before: Sitting = { ...sitting(START, 1500, 0), lookUps: undefined, walked: undefined };
    const later = bookRates([before, ...counted], 'es', 'reloj')!;
    expect(lookUpLine(later.now, later.began, later.fromStart)).toBe(
      'In this book you look up about 1 word in every 100 you read. Earlier in this book, you looked up 1 word in every 25.',
    );
  });
});

describe("a book's rate when you began it and now (PG4)", () => {
  it('compares the first and the last 2,000 words read', () => {
    const all = [sitting(START, 1000, 40), sitting(START + DAY, 1000, 40), sitting(START + 2 * DAY, 1500, 20), sitting(START + 3 * DAY, 1500, 15)];
    const rates = bookRates(all, 'es', 'reloj');
    expect(rates && wordsPerLookUp(rates.began)).toBe(25);
    expect(rates && wordsPerLookUp(rates.now)).toBe(86);
  });

  it('is left out until there is enough for both, with no sitting in both', () => {
    expect(bookRates([sitting(START, BOOK_SPAN + 500, 10)], 'es', 'reloj')).toBeNull();
    expect(bookRates([sitting(START, 1500, 10), sitting(START + DAY, 1500, 10)], 'es', 'reloj')).toBeNull();
  });
});

describe('chapters compared (Reading log, version 28)', () => {
  const inChapter = (chapter: string, section: number): Partial<Sitting> => ({ startChapter: chapter, endChapter: chapter, startSection: section, endSection: section });
  const rates = (...all: Sitting[]) => chapterRates(all, 'es', 'reloj').map(({ chapter, per100 }) => [chapter, per100]);

  it('gives the words looked up for every 100 read, in the order of the book, each chapter over all its sessions', () => {
    expect(rates(sitting(START + DAY, 1000, 20, inChapter('II', 2)), sitting(START, 400, 30, inChapter('I', 1)), sitting(START + 2 * DAY, 600, 40, inChapter('I', 1)))).toEqual([['I', 7], ['II', 2]]);
  });

  it('takes the counts of each chapter from a session that went through several', () => {
    const chapters = [{ chapter: 'I', section: 1, read: 500, lookUps: 50, walked: 0 }, { chapter: 'II', section: 2, read: 1000, lookUps: 10, walked: 0 }];
    expect(rates(sitting(START, 1500, 60, { chapters }))).toEqual([['I', 10], ['II', 1]]);
  });

  it('leaves out an older session through two chapters, a chapter with little read, and one mostly gone through with Next', () => {
    expect(
      rates(
        sitting(START, 1000, 20, { startChapter: 'I', endChapter: 'II', startSection: 1, endSection: 2 }),
        sitting(START, 499, 20, inChapter('III', 3)),
        sitting(START, 1000, 20, { ...inChapter('IV', 4), walked: 21 }),
      ),
    ).toEqual([]);
  });

  it('keeps chapter I of one part apart from chapter I of the next', () => {
    expect(rates(sitting(START, 500, 5, inChapter('I', 1)), sitting(START, 500, 10, inChapter('I', 9)))).toEqual([['I', 1], ['I', 2]]);
  });

  it('counts a chapter on the session it was read in, and not on one begun before chapters were counted', () => {
    const place = { chapter: 'I', section: 1 };
    const now = withOpened(withRead(withRead(sitting(START, 0, 0, { chapters: [] }), 30, place), 20), 'reader', place);
    expect([now.read, now.lookUps, now.chapters]).toEqual([50, 1, [{ ...place, read: 30, lookUps: 1, walked: 0 }]]);
    expect(withRead(sitting(START, 10, 0), 30, place).chapters).toBeUndefined();
  });

  it('reads the chapters of a stored session back, without what HiLight did not write', () => {
    const chapter = { chapter: 'I', section: 1, read: 5, lookUps: 1, walked: 0 };
    expect(cleanSitting({ ...sitting(START, 5, 1), chapters: [chapter, { ...chapter, read: -1 }, null, 'I'] })!.chapters).toEqual([chapter]);
  });
});

describe('the first page then and today (PG7)', () => {
  const today = (levels: Record<string, Level>) => (word: string) => levels[word] ?? 0;

  it("takes a word's level then from its first change since the opening, bulk marks included", () => {
    const all = [
      sitting(START - DAY, 100, 0, { words: [{ word: 'antes', from: 0, to: 1 }] }),
      sitting(START, 100, 0, { words: [{ word: 'relojero', from: 0, to: 1 }] }),
      sitting(START + DAY, 100, 0, { words: [{ word: 'relojero', from: 1, to: 2 }, { word: 'taller', from: 1, to: 2 }] }),
      sitting(START + 2 * DAY, 100, 0, { bulk: [{ at: START + 2 * DAY, level: 2, words: ['pueblo', 'taller'] }] }),
    ];
    const then = levelsThen(all, 'es', START, ['relojero', 'taller', 'pueblo', 'antes', 'aceite'], today({ relojero: 2, taller: 2, pueblo: 2, antes: 1, aceite: 1 }));
    expect(Object.fromEntries(then)).toEqual({ relojero: 0, taller: 1, pueblo: 0, antes: 1, aceite: 1 });
  });

  it('says on how many days the book was read, and between which dates', () => {
    const all = [sitting(START, 100, 0), sitting(START + 60 * 60 * 1000, 100, 0), sitting(START + 89 * DAY, 100, 0)];
    const read = daysRead(all, 'es', 'reloj')!;
    expect(read.days).toBe(2);
    expect(daysReadSaid(read, START)).toBe('You read it on 2 days, between 4 September and 2 December.');
    expect(daysReadSaid({ days: 1, first: START, last: START }, START)).toBe('You read it on one day, 4 September.');
    expect(daysRead(all, 'es', 'other')).toBeNull();
  });
});

describe('covers compared with the book being read (PG6)', () => {
  it('is "like" within 3 points, else easier or harder', () => {
    expect(compareShares(0.67, 0.64)).toBe('like');
    expect(compareShares(0.61, 0.64)).toBe('like');
    expect(compareShares(0.68, 0.64)).toBe('easier');
    expect(compareShares(0.6, 0.64)).toBe('harder');
  });

  it('says it with the short title of the book being read', () => {
    expect(shortTitle('El reloj de la montaña')).toBe('El reloj');
    expect(shortTitle('Niebla')).toBe('Niebla');
    expect(shortTitle('Platero y yo')).toBe('Platero y');
    expect(comparisonSaid('easier', 'El reloj')).toBe('Easier for you than El reloj');
    expect(comparisonSaid('like', 'El reloj')).toBe('About as hard as El reloj for you');
    expect(comparisonSaid('harder', 'El reloj')).toBe('Harder for you than El reloj');
  });
});
