/** "Before you read" on Ratón Pérez (story SF1): the book's 20 most used words, then the next page's, in order. */
import { describe, expect, it, vi } from 'vitest';
import { openEpub } from '../src/epub/epub';
import { MOST_USED, wordsOf } from '../src/pile/pile';
import { bookSections, countsAround, wordsAfter } from '../src/pile/scan';
import { UNKNOWN } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

describe('Before you read on Ratón Pérez (SF1)', () => {
  it('starts with the 20 most used words in the book, then the next page in reading order', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('tests/fixtures/raton-perez.epub')));
    const sections = await bookSections(book, 'es', 0);
    // The first section with a story's worth of words, at its top.
    const sectionIndex = sections.findIndex((s) => s.keys.length > 200);
    const place = { sectionIndex, fraction: 0 };
    const counts = countsAround(sections, place);
    const next = wordsAfter(sections, place);
    const names = new Set(['pérez', 'buby', 'mari']);
    const words = wordsOf('before', { counts, next, looked: () => 0, level: () => UNKNOWN, outside: (w) => names.has(w), marked: [] }).map((c) => c.word);

    const used = (w: string) => counts.get(w)!.met + counts.get(w)!.ahead;
    const top = [...counts.keys()].filter((w) => !names.has(w)).sort((a, b) => used(b) - used(a) || (a < b ? -1 : 1));
    expect(words.slice(0, MOST_USED)).toEqual(top.slice(0, MOST_USED));
    expect(words).not.toContain('pérez');
    // Then the page's words, in the order they come, each once, none of the 20 again.
    const page = [...new Set(next)].filter((w) => !names.has(w) && !top.slice(0, MOST_USED).includes(w));
    expect(words.slice(MOST_USED, MOST_USED + 30)).toEqual(page.slice(0, 30));
  });
});
