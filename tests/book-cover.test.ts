// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chunkPatterns } from '../src/phrases/chunks';
import { phrasesInside } from '../src/phrases/book-cover';
import { readOf } from './read-of';
import type { SavedPhrase } from '../src/phrases/db';

const phrase = (words: string[]): SavedPhrase => ({ language: 'es', id: words.join(' '), text: words.join(' '), words, translation: null, sentence: null, book: null, level: 1, saved: '2026-12-14' });

describe('saved phrases found in the whole book', () => {
  it('counts the counted words inside each phrase found, within one block, not across a stop', async () => {
    const patterns = chunkPatterns([phrase(['a', 'pesar'])], (w) => w, 'es')!;
    const read = readOf([['a pesar de todo. a pesar', 'a', 'pesar']], 'es');
    const inside = await phrasesInside(read, patterns);
    expect(inside.get('a')?.get('a pesar')).toBe(2);
    expect(inside.get('pesar')?.get('a pesar')).toBe(2);
    expect(inside.has('de')).toBe(false);
  });
});
