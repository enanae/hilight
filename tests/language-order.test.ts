// @vitest-environment node
// R23 nina-1: the start page's "I am learning" menu lists the reader's own languages first, the one used last at the
// top, then the rest in the app's order.
import { describe, expect, it } from 'vitest';
import { orderLanguages } from '../src/app/language-order';
import { LANGUAGES } from '../src/app/state';

const codes = (list: { code: string; group: number }[]) => list.map((l) => `${l.code}${l.group}`);

describe('the language menu', () => {
  it('puts the languages with books or words first, the most recently used first, then the rest', () => {
    const ordered = orderLanguages(LANGUAGES, {
      books: [
        { language: 'fr', openedAt: 300 },
        { language: 'nb', openedAt: 500 },
        { language: 'nb', openedAt: 100 },
      ],
      withWords: new Set(['fr', 'nb', 'de']),
      current: 'it',
      chosenAt: 900,
    });
    expect(codes(ordered).slice(0, 5)).toEqual(['it0', 'nb0', 'fr0', 'de0', 'en1']);
    expect(ordered).toHaveLength(LANGUAGES.length);
    // The rest keep the app's order.
    expect(ordered.filter((l) => l.group === 1).map((l) => l.code)).toEqual(LANGUAGES.map((l) => l.code).filter((c) => !['it', 'nb', 'fr', 'de'].includes(c)));
  });

  it('keeps a language picked long ago below one read since', () => {
    const ordered = orderLanguages(LANGUAGES, { books: [{ language: 'nb', openedAt: 500 }], withWords: new Set(), current: 'fr', chosenAt: 100 });
    expect(codes(ordered).slice(0, 3)).toEqual(['nb0', 'fr0', 'en1']);
  });
});
