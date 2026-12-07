import { describe, expect, it } from 'vitest';
import type { Book } from '../src/types';
import { countsFrom, foldText, scanBookIndex, scanBookWords, withoutAccents, wordsInSentencesWith } from '../src/vocab/book-scan';

function fakeBook(sections: (string[] | null)[]): Book {
  return {
    title: 'Test',
    author: 'Someone',
    language: 'es',
    toc: [],
    sectionCount: sections.length,
    section: async (index) => ({ index, html: '', css: '' }),
    textBlocks: async (index) => sections[index] ?? Promise.reject(new Error('broken section')),
    resolve: () => null,
    close: () => {},
  };
}

const BOOK = fakeBook([
  ['El gato come. El perro duerme en la casa.'],
  null,
  ['El hipopótamo grita al perro.', 'La casa es grande.'],
]);

describe('scanBookIndex (stories VT3, VT5)', () => {
  it('counts words as scanBookWords does', async () => {
    const index = await scanBookIndex(BOOK, 'es');
    expect(index.words).toEqual(await scanBookWords(BOOK, 'es'));
    expect(index.sections).toHaveLength(3);
    expect(index.sections[1]!.size).toBe(0);
  });

  it('counts from a section to the end of the book', async () => {
    const index = await scanBookIndex(BOOK, 'es');
    const from = countsFrom(index, 2);
    expect(from.get('perro')).toBe(1);
    expect(from.get('gato')).toBeUndefined();
    expect(countsFrom(index, 0).get('perro')).toBe(2);
  });

  it('finds the words of the sentences that hold the text typed, without its accents', async () => {
    const index = await scanBookIndex(BOOK, 'es');
    const found = wordsInSentencesWith(index, 'hipopotamo');
    expect(found.has('grita')).toBe(true);
    expect(found.has('perro')).toBe(true);
    expect(found.has('gato')).toBe(false);
    expect(wordsInSentencesWith(index, '  ').size).toBe(0);
  });

  it('keeps each sentence apart from the others in its block', async () => {
    const index = await scanBookIndex(BOOK, 'es');
    expect(wordsInSentencesWith(index, 'gato').has('duerme')).toBe(false);
  });

  it('matches inside words for a language written without spaces', async () => {
    const index = await scanBookIndex(fakeBook([['猫が好きです。犬も好き。']]), 'ja');
    expect(index.sentences).toHaveLength(2);
    expect(wordsInSentencesWith(index, '犬').size).toBeGreaterThan(0);
  });
});

describe('text without its accents', () => {
  it('takes off accents and writes letters that have none to take off as plain ones (ł, ø, æ, ß)', () => {
    expect(withoutAccents('embuçado')).toBe('embucado');
    expect(withoutAccents('Łódź')).toBe('Lodz');
    expect(withoutAccents('søster')).toBe('soster');
    expect(withoutAccents('blåbærsyltetøy')).toBe('blabaersyltetoy');
    expect(withoutAccents('Straße')).toBe('Strasse');
    expect(withoutAccents('늑대 オオカミ')).toBe('늑대 オオカミ');
    expect(foldText('ŁÓDŹ')).toBe('lodz');
  });
});
