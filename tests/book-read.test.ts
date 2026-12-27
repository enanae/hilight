// @vitest-environment node
/** One read of the book answers every question about its words (22 Dec 2026: each question split the whole book again). */
import { describe, expect, it, vi } from 'vitest';
import * as bookText from '../src/text/book-text';
import type { Book } from '../src/types';
import { readBook } from '../src/vocab/book-scan';
import { findOccurrences } from '../src/vocab/occurrences';
import { examplesInBook } from '../src/vocab/word-examples';
import { readOf } from './read-of';

const bookOf = (sections: string[][]): Book => ({ title: '', sectionCount: sections.length, textBlocks: async (index: number) => sections[index]! }) as unknown as Book;

describe('where words stand in a read of the book', () => {
  it('gives the paragraphs that hold a chosen word, with where it stands and how often it came before in its section', async () => {
    const read = readOf([['La casa.', 'Nada.', 'Una casa y otra casa.'], ['Casa.']], 'es');
    const casa = await read.wordsWhere((word) => word === 'casa');
    const place = (nth: number, start: number) => ({ word: 'casa', nth, start, end: start + 4, isName: false });
    expect(read.sections.map((section) => section.blocksHolding(casa))).toEqual([
      [
        { block: 0, textStart: 0, places: [place(0, 3)] },
        { block: 2, textStart: 13, places: [place(1, 4), place(2, 16)] },
      ],
      [{ block: 0, textStart: 0, places: [place(0, 0)] }],
    ]);
  });

  it('asks about each different word once, however often it comes', async () => {
    const asked = vi.fn(() => false);
    await readOf([['a b a b', 'a b c'], ['c a']], 'es').wordsWhere(asked);
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it('gives a paragraph its words back with their stops', () => {
    const [section] = readOf([['Uno.', 'Ven aquí. Ahora no']], 'es').sections;
    expect(section!.blockWords(1)).toEqual({ words: ['ven', 'aquí', 'ahora', 'no'], counted: [true, true, true, true], stops: [false, true, false, false] });
  });
});

describe('a question about one word of a long book', () => {
  it('splits no paragraph into words again', async () => {
    const paragraphs = Array.from({ length: 300 }, (_, i) => (i === 150 ? 'El gato negro duerme en la cama.' : `Esta es otra frase número ${i}.`));
    const text = { book: bookOf([paragraphs, paragraphs]), language: 'es', splitting: 0 };
    await readBook(text);
    const split = vi.spyOn(bookText, 'tokenizeBlock');
    const { occurrences } = await findOccurrences(text, (key) => key === 'gato');
    expect(occurrences.map((o) => o.sectionIndex)).toEqual([0, 1]);
    expect(split).not.toHaveBeenCalled();
    split.mockRestore();
  });

  it('finds the word in a sentence printed over two paragraphs, with its place on the page', async () => {
    const text = { book: bookOf([['Una casa. Era la', '  vieja casa del pueblo.']]), language: 'es', splitting: 0 };
    const { occurrences } = await findOccurrences(text, (key) => key === 'casa');
    expect(occurrences.map((o) => [o.sentence, o.form, o.nth])).toEqual([['Una casa.', 'casa', 0], ['Era la vieja casa del pueblo.', 'casa', 1]]);
  });

  it("takes each form's first good sentence in each chapter, and stops there", async () => {
    const text = { book: bookOf([['La casa es grande. La casa es vieja.', 'Mi casa está lejos de aquí.'], ['Las casas son muy bonitas.', 'Una casa se vende hoy.']]), language: 'es', splitting: 0 };
    const { examples, whole } = await examplesInBook(text, (key) => key === 'casa' || key === 'casas');
    expect(whole).toBe(true);
    expect([...examples]).toEqual([
      ['casa', [{ section: 0, sentence: 'La casa es grande.' }, { section: 1, sentence: 'Una casa se vende hoy.' }]],
      ['casas', [{ section: 1, sentence: 'Las casas son muy bonitas.' }]],
    ]);
  });
});

describe('a read overtaken by a newer word splitting', () => {
  it('stops, and gives what the newer read gives', async () => {
    let asked = 0;
    const sections = Array.from({ length: 50 }, (_, i) => [`Frase número ${i}.`]);
    const book = { ...bookOf(sections), textBlocks: async (index: number) => (asked++, sections[index]!) } as Book;
    const older = readBook({ book, language: 'es', splitting: 0 });
    const newer = readBook({ book, language: 'es', splitting: 1 });
    expect(await older).toBe(await newer);
    expect(asked).toBeLessThan(60);
  });
});
