import { describe, expect, it } from 'vitest';
import type { PhrasePlace } from '../src/phrases/also-seen';
import { goodExamples, nearestFirst } from '../src/phrases/other-examples';

const place = (sectionIndex: number, sentence: string): PhrasePlace => ({ sectionIndex, sentence, start: 0, end: 1, word: 'me', nth: 0, at: 0 });
const sentences = (places: readonly PhrasePlace[] | null) => places?.map(({ sentence }) => sentence);

describe('other sentences of the book with a marked phrase', () => {
  const places = [place(0, 'a'), place(1, 'b'), place(1, 'here'), place(1, 'c'), place(2, 'a'), place(2, 'd')];

  it('come latest read first, then those still to come, each once and never the one being read', () => {
    expect(sentences(nearestFirst(places, { sentence: 'here', sectionIndex: 1 }))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('are split at the chapter being read where the sentence is not among them', () => {
    expect(sentences(nearestFirst(places, { sentence: 'elsewhere', sectionIndex: 1 }))).toEqual(['c', 'here', 'b', 'a', 'd']);
    expect(sentences(nearestFirst(places, { sentence: 'elsewhere', sectionIndex: 9 }))).toEqual(['d', 'a', 'c', 'here', 'b']);
  });

  it('are whole sentences short enough to show uncut', async () => {
    const long = `Me gusta leer ${'y leer '.repeat(60)}mucho.`;
    const found = [place(0, long), place(0, 'Me gusta'), place(0, 'Me gusta aprender muchas cosas.'), place(0, 'A mí me gusta cantar en casa.'), place(0, 'No me gusta nada el frío.')];
    expect(sentences(await goodExamples(found, 'es', 2, new AbortController().signal))).toEqual(['Me gusta aprender muchas cosas.', 'A mí me gusta cantar en casa.']);
  });

  it('are given up when the panel has closed', async () => {
    const closed = new AbortController();
    closed.abort();
    expect(await goodExamples(places, 'es', 2, closed.signal)).toBeNull();
  });
});
