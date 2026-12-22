// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Book } from '../src/types';
import { bookReadNow, readBook, scanBookWords, wordsInSentencesWith, type BookText } from '../src/vocab/book-scan';
import { searchFold, withoutAccents } from '../src/text/word-key';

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

const text = (book: Book, splitting = 0): BookText => ({ book, language: 'es', splitting });

describe('a read of the book (stories VT3, VT5)', () => {
  it('counts words as scanBookWords does', async () => {
    const index = await readBook({ book: BOOK, language: 'es', splitting: 0 });
    expect(index.words).toEqual(await scanBookWords(BOOK, 'es'));
    expect(index.sections).toHaveLength(3);
    expect(index.sections[1]!.hasCounted()).toBe(false);
  });

  it('counts from a section to the end of the book', async () => {
    const index = await readBook({ book: BOOK, language: 'es', splitting: 0 });
    const from = index.countsFrom(2);
    expect(from.get('perro')).toBe(1);
    expect(from.get('gato')).toBeUndefined();
    expect(index.countsFrom(0).get('perro')).toBe(2);
  });

  it('finds the words of the sentences that hold the text typed, without its accents', async () => {
    const index = await readBook({ book: BOOK, language: 'es', splitting: 0 });
    const found = wordsInSentencesWith(index, 'hipopotamo');
    expect(found.has('grita')).toBe(true);
    expect(found.has('perro')).toBe(true);
    expect(found.has('gato')).toBe(false);
    expect(wordsInSentencesWith(index, '  ').size).toBe(0);
  });

  it('keeps each sentence apart from the others in its block', async () => {
    const index = await readBook({ book: BOOK, language: 'es', splitting: 0 });
    expect(wordsInSentencesWith(index, 'gato').has('duerme')).toBe(false);
  });

  it('matches inside words for a language written without spaces', async () => {
    const index = await readBook({ book: fakeBook([['猫が好きです。犬も好き。']]), language: 'ja', splitting: 0 });
    expect(wordsInSentencesWith(index, '犬').size).toBeGreaterThan(0);
  });
});

describe('one read of the book for the footline, Vocabulary and Sort (edge paths, situations 4)', () => {
  it('reads each section once, whoever asks', async () => {
    const reads: number[] = [];
    const book = { ...BOOK, textBlocks: (index: number) => (reads.push(index), BOOK.textBlocks(index)) };
    expect(bookReadNow(text(book, 0))).toBeNull();
    const [index, other] = await Promise.all([readBook(text(book)), readBook(text(book))]);
    await readBook(text(book, 0));
    // The section that can't be read is tried once more.
    expect(reads).toEqual([0, 1, 1, 2]);
    expect(bookReadNow(text(book, 0))).toBe(other);
    expect(index.words.get('perro')).toBe(2);
    expect(index.countsFrom(2).get('hipopótamo')).toBe(1);
  });

  it('reads the book again for another language or word splitting', async () => {
    const reads: number[] = [];
    const book = { ...BOOK, textBlocks: (index: number) => (reads.push(index), BOOK.textBlocks(index)) };
    await readBook(text(book, 0));
    await readBook(text(book, 1));
    expect(reads).toHaveLength(8);
    expect(bookReadNow(text(book, 0))).toBeNull();
  });

  it('tells a second reader of the book how far the read has come', async () => {
    const book = { ...BOOK };
    const first: number[] = [];
    const second: number[] = [];
    const reading = readBook(text(book, 0), (fraction) => first.push(fraction));
    await readBook(text(book, 0), (fraction) => second.push(fraction));
    await reading;
    expect(first).toEqual([1 / 3, 2 / 3, 1]);
    expect(second.at(-1)).toBe(1);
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
    expect(searchFold('ŁÓDŹ', 'pl')).toBe('lodz');
  });
});
