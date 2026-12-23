// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { setAnalyser, type Token } from '../src/text/tokenizer';
import type { Book } from '../src/types';
import { bookHoldsBlock, readBook, scanBookWords, stopReading } from '../src/vocab/book-scan';

/** A book whose sections hold the given blocks; a null section fails to load. */
function fakeBook(sections: (string[] | null)[]): Book {
  return {
    title: 'Test',
    author: 'Someone',
    language: 'en',
    toc: [],
    sectionCount: sections.length,
    section: async (index) => ({ index, html: '', css: '' }),
    textBlocks: async (index) => sections[index] ?? Promise.reject(new Error('broken section')),
    resolve: () => null,
    close: () => {},
  };
}

describe('scanBookWords', () => {
  it('counts each normalised word across sections', async () => {
    const words = await scanBookWords(fakeBook([['The cat sat.', 'The dog.'], ['the CAT ran']]), 'en');
    expect(words).toEqual(new Map([['the', 3], ['cat', 2], ['sat', 1], ['dog', 1], ['ran', 1]]));
  });

  it('skips a section that fails to load', async () => {
    const words = await scanBookWords(fakeBook([['one two'], null, ['two']]), 'en');
    expect(words).toEqual(new Map([['one', 1], ['two', 2]]));
  });

  it('reports progress after each section', async () => {
    const progress: number[] = [];
    await scanBookWords(fakeBook([['a'], null, ['b'], ['c']]), 'en', (fraction) => progress.push(fraction));
    expect(progress).toEqual([0.25, 0.5, 0.75, 1]);
  });
});

describe('a book closed while it is read', () => {
  it('is read no further, and is read whole when it is opened again (23 Dec 2026)', async () => {
    const asked: number[] = [];
    const sections = [['The cat sat.'], ['The dog.'], ['A bird.']];
    const book = fakeBook(sections);
    book.textBlocks = async (index) => {
      asked.push(index);
      if (asked.length === 2) stopReading(book);
      return sections[index]!;
    };
    const text = { book, language: 'en', splitting: 0 };
    await expect(readBook(text)).rejects.toThrow('closed');
    expect(asked).toEqual([0, 1]);
    expect((await readBook(text)).sections).toHaveLength(3);
  });
});

describe('a read that rests while nobody needs it', () => {
  it('goes on where it was once it is needed again', async () => {
    let wake = () => {};
    let needed = false;
    const progress: number[] = [];
    const counted = scanBookWords(fakeBook([['one'], ['two']]), 'en', (fraction) => progress.push(fraction), () => (needed ? null : new Promise((resolve) => (wake = resolve))));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(progress).toEqual([]);
    needed = true;
    wake();
    expect(await counted).toEqual(new Map([['one', 1], ['two', 1]]));
  });
});

describe('bookHoldsBlock', () => {
  // Ane, 18 Dec 2026: each word the Chinese pack answered for again started a new read of the whole book.
  it('tells a block of the book from a word or sentence looked up elsewhere', async () => {
    const book = fakeBook([['The cat sat.', 'The  dog\nran.'], ['A bird.']]);
    expect(bookHoldsBlock(book, ['The cat sat.'])).toBe(false);
    await readBook({ book, language: 'en', splitting: 0 });
    expect(bookHoldsBlock(book, ['cat', 'The cat'])).toBe(false);
    expect(bookHoldsBlock(book, ['cat', 'A bird.'])).toBe(true);
    expect(bookHoldsBlock(book, ['The dog ran.'])).toBe(false);
    expect(bookHoldsBlock(book, ['The  dog\nran.'])).toBe(true);
  });
});

describe('with an analyser', () => {
  afterEach(() => setAnalyser('en', null));

  it('counts words by their dictionary form', async () => {
    // Every word is saved under its first letter, so "cat" and "cats" are one word.
    setAnalyser('en', {
      tokenize: (text) =>
        text.split(/(\W+)/).filter(Boolean).map((part) =>
          /\w/.test(part) ? { text: part, isWord: true, lemma: part[0]!.toLowerCase() } : { text: part, isWord: false },
        ),
    });
    const book = fakeBook([['cat cats.', 'Cows moo.']]);
    expect(await scanBookWords(book, 'en')).toEqual(new Map([['c', 3], ['m', 1]]));
  });

  it('leaves grammar words out of the count', async () => {
    setAnalyser('en', {
      tokenize: (text) =>
        text.split(/(\W+)/).filter(Boolean).map((part): Token =>
          !/\w/.test(part) ? { text: part, isWord: false } : part === 'the' ? { text: part, isWord: true, isGrammar: true } : { text: part, isWord: true },
        ),
    });
    expect(await scanBookWords(fakeBook([['the cat sat', 'the dog']]), 'en')).toEqual(new Map([['cat', 1], ['sat', 1], ['dog', 1]]));
  });
});
