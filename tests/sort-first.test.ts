/** "Most common in this book" on Ratón Pérez (story SF1): the book's words, most used first, all the way down. */
import { describe, expect, it, vi } from 'vitest';
import { openEpub } from '../src/epub/epub';
import { wordsOf } from '../src/pile/pile';
import { countsAround } from '../src/pile/scan';
import { readBook } from '../src/vocab/book-scan';
import { countedIn } from './read-of';
import { UNKNOWN } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

describe('Before you read on Ratón Pérez (SF1)', () => {
  it('offers the book\'s words most used first, past the first 20', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('tests/fixtures/raton-perez.epub')));
    const { sections } = await readBook({ book, language: 'es', splitting: 0 });
    // The first section with a story's worth of words, at its top.
    const sectionIndex = sections.findIndex((s) => countedIn(s).length > 200);
    const place = { sectionIndex, fraction: 0, pageChars: 1500 };
    const counts = countsAround(sections, place);
    const names = new Set(['pérez', 'buby', 'mari']);
    const words = wordsOf('before', { counts, looked: () => 0, level: () => UNKNOWN, outside: (w) => names.has(w), marked: [] }).map((c) => c.word);

    const used = (w: string) => counts.get(w)!.met + counts.get(w)!.ahead;
    // Ties in the order the words are first met in the book (Ane, 10 Dec), not in the order of the alphabet: the counts
    // keep the book's words in reading order, and the sort keeps that order among equals.
    const top = [...counts.keys()].filter((w) => !names.has(w)).sort((a, b) => used(b) - used(a));
    expect(words.slice(0, 60)).toEqual(top.slice(0, 60));
    expect(words).not.toContain('pérez');
    // Never a word used less than one after it.
    for (let i = 1; i < words.length; i++) expect(used(words[i]!)).toBeLessThanOrEqual(used(words[i - 1]!));
  });
});
