// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Book } from '../src/types';
import { findOccurrences, placeInBook } from '../src/vocab/occurrences';

/** A book whose sections hold the given blocks. */
function bookOf(sections: string[][]): Book {
  return { sectionCount: sections.length, textBlocks: async (index: number) => sections[index] ?? [] } as unknown as Book;
}

describe('a word\'s sentences in a book', () => {
  it('include the word printed with a capital in mid-sentence (Ane, 10 Dec: el Apagador)', async () => {
    const book = bookOf([['Dumbledore le dejó el Apagador en su testamento.']]);
    const { occurrences } = await findOccurrences({ book, language: 'es', splitting: 0 }, (key) => key === 'apagador');
    expect(occurrences.map((o) => o.sentence)).toEqual(['Dumbledore le dejó el Apagador en su testamento.']);
  });

  it('are each sentence that holds it, once, in reading order, with the form met and which of the section\'s words it is', async () => {
    const book = bookOf([['La casa es grande. Las casas y la casa son rojas.'], ['Sin nada.', 'Otra casa.']]);
    const { occurrences, sectionStarts } = await findOccurrences({ book, language: 'es', splitting: 0 }, (key) => key === 'casa' || key === 'casas');
    expect(occurrences.map((o) => [o.sectionIndex, o.sentence, o.word, o.nth])).toEqual([
      [0, 'La casa es grande.', 'casa', 0],
      [0, 'Las casas y la casa son rojas.', 'casas', 0],
      [1, 'Otra casa.', 'casa', 0],
    ]);
    // Places run from 0 to 1 through the book, and each section's start is one of them.
    expect(occurrences[0]!.at).toBe(0);
    expect(occurrences[1]!.at).toBeGreaterThan(occurrences[0]!.at);
    expect(occurrences[2]!.at).toBeGreaterThan(sectionStarts[1]!);
    expect(sectionStarts).toHaveLength(3);
    expect(sectionStarts.at(-1)).toBe(1);
  });

  it('give each of several words its own sentences, when asked, so two words can share one', async () => {
    const book = bookOf([['El ratón y el diente. Otro diente.']]);
    const wanted = (key: string) => key === 'ratón' || key === 'diente';
    const { occurrences } = await findOccurrences({ book, language: 'es', splitting: 0 }, wanted, undefined, (key) => key);
    expect(occurrences.map((o) => [o.word, o.sentence])).toEqual([
      ['ratón', 'El ratón y el diente.'],
      ['diente', 'El ratón y el diente.'],
      ['diente', 'Otro diente.'],
    ]);
  });

  it('count a section that cannot be read as empty', async () => {
    const book = { sectionCount: 2, textBlocks: async (index: number) => (index === 0 ? Promise.reject(new Error('broken')) : ['Una casa.']) } as unknown as Book;
    const { occurrences } = await findOccurrences({ book, language: 'es', splitting: 0 }, (key) => key === 'casa');
    expect(occurrences.map((o) => o.sectionIndex)).toEqual([1]);
  });
});

describe('the reader\'s place in the book', () => {
  it('is the section\'s start plus how far through it the reader is', () => {
    expect(placeInBook([0, 0.25, 1], 0, 0.5)).toBeCloseTo(0.125);
    expect(placeInBook([0, 0.25, 1], 1, 0.5)).toBeCloseTo(0.625);
  });
});

describe('lines a book put in paragraphs of their own', () => {
  it('joins a line that stops mid-sentence with the next, keeping the lengths', async () => {
    const { joinBrokenLines } = await import('../src/vocab/occurrences');
    const lines = ['Tłuja siedzi wśród pościeli. Wielka jej', 'głowa się chwieje.', 'Nowy akapit.', 'Inny.'];
    expect(joinBrokenLines(lines)).toEqual([
      { text: 'Tłuja siedzi wśród pościeli. Wielka jej głowa się chwieje.', length: lines[0]!.length + lines[1]!.length, lines: [{ block: 0, shift: 0 }, { block: 1, shift: lines[0]!.length + 1 }] },
      { text: 'Nowy akapit.', length: 12, lines: [{ block: 2, shift: 0 }] },
      { text: 'Inny.', length: 5, lines: [{ block: 3, shift: 0 }] },
    ]);
  });
});
