// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { countedBefore, placesInBook, timesInBook } from '../src/phrases/also-seen';
import type { SavedPhrase } from '../src/phrases/db';
import type { Book } from '../src/types';

/** A book of the given sections, each a list of blocks of text. */
function bookOf(sections: string[][]): Book {
  return { title: 'T', author: 'A', language: 'es', toc: [], sectionCount: sections.length, section: async () => ({ html: '' }), textBlocks: async (i: number) => sections[i] ?? [], resolve: () => null, close: () => undefined } as unknown as Book;
}

const row = (words: string[]): SavedPhrase => ({ language: 'es', id: words.join(' '), text: words.join(' '), words, translation: null, sentence: null, book: null, level: 1, saved: '' });

/** A small form table: lleno and llena are one word. */
const formOf = (word: string) => (word === 'llena' || word === 'llenas' || word === 'llenos' ? 'lleno' : word);

describe('how many times a phrase is in the book (Ane, 10 Dec)', () => {
  it('counts every place, in every section, in any form', async () => {
    const book = bookOf([['La casa estaba llena de flores.', 'Un vaso lleno de agua.'], ['Nada.', 'Las cajas llenas de libros, y otra llena de ropa.']]);
    expect(await timesInBook({ book, language: 'es', splitting: 0 }, row(['llena', 'de']), formOf)).toBe(4);
  });

  it('does not count the words apart', async () => {
    const book = bookOf([['La llena luna de agosto.']]);
    expect(await timesInBook({ book, language: 'es', splitting: 0 }, row(['llena', 'de']), formOf)).toBe(0);
  });

  it('keeps the count, so that the phrase opened again shows it at once', async () => {
    const book = bookOf([['Sin embargo, no.', 'Y sin embargo sí.']]);
    const phrase = row(['sin', 'embargo']);
    expect(countedBefore({ book, language: 'es', splitting: 0 }, phrase)).toBeNull();
    expect(await timesInBook({ book, language: 'es', splitting: 0 }, phrase, (w) => w)).toBe(2);
    expect(countedBefore({ book, language: 'es', splitting: 0 }, phrase)).toBe(2);
  });

  it('counts a saved grammar pattern in any of its forms, around any word (it was counted 0 times)', async () => {
    const { loadPatterns, patternWords } = await import('../src/phrases/grammar-patterns');
    const pattern = (await loadPatterns('es')).find((p) => p.shown === 'ir a + infinitive')!;
    const words = patternWords(pattern);
    const saved: SavedPhrase = { ...row(words), text: pattern.shown };
    const book = bookOf([['Voy a comer pan.', 'Iban a decir algo.'], ['Va a la playa.']]);
    expect(await timesInBook({ book, language: 'es', splitting: 0 }, saved, (w) => w)).toBe(2);
  });

  it('counts a pattern whose optional first word is left out, after a full stop (acabar de: it was counted 0 times)', async () => {
    const { loadPatterns, patternWords } = await import('../src/phrases/grammar-patterns');
    const pattern = (await loadPatterns('es')).find((p) => p.shown === 'acabar de + infinitive')!;
    const words = patternWords(pattern);
    const saved: SavedPhrase = { ...row(words), text: pattern.shown };
    const book = bookOf([['Tomás abrió la puerta. Acababa de llegar de la ciudad. Acabo de comer.']]);
    const formOf = (word: string) => ({ acababa: 'acabar', acabo: 'acabar' })[word] ?? word;
    expect(await timesInBook({ book, language: 'es', splitting: 0 }, saved, formOf)).toBe(2);
  });

  it('stops when the panel closes', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await timesInBook({ book: bookOf([['sin embargo']]), language: 'es', splitting: 0 }, row(['sin', 'embargo']), (w) => w, controller.signal)).toBeNull();
  });
});

describe("every place of a phrase, for its page's Context (Ane, 10 Dec)", () => {
  it('lists each place with its sentence and the phrase as printed, as many as the count', async () => {
    const book = bookOf([['La casa estaba llena de flores. Un vaso lleno de agua.'], ['Nada.']]);
    const phrase = row(['llena', 'de']);
    const places = (await placesInBook({ book, language: 'es', splitting: 0 }, phrase, formOf))!;
    expect(places.map((p) => [p.sentence, p.sentence.slice(p.start, p.end), p.sectionIndex])).toEqual([
      ['La casa estaba llena de flores.', 'llena de', 0],
      ['Un vaso lleno de agua.', 'lleno de', 0],
    ]);
    expect(await timesInBook({ book, language: 'es', splitting: 0 }, phrase, formOf)).toBe(places.length);
  });

  it('says where each place is for Open in book: its first word and how many of that word come before it in the section', async () => {
    const book = bookOf([['Llena de gente. La casa estaba llena de flores.', 'Otra vez llena de agua.'], ['Llena de luz.']]);
    const places = (await placesInBook({ book, language: 'es', splitting: 0 }, row(['llena', 'de']), formOf))!;
    expect(places.map((p) => [p.sectionIndex, p.word, p.nth])).toEqual([
      [0, 'llena', 0],
      [0, 'llena', 1],
      [0, 'llena', 2],
      [1, 'llena', 0],
    ]);
  });
});
