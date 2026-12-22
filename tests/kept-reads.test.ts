// @vitest-environment node
/** A book opened again is not read through again: its read is kept while its text is split the same way (22 Dec 2026). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setCorrections } from '../src/text/corrections';
import { setAnalyser, type Analyser } from '../src/text/tokenizer';
import type { Book } from '../src/types';
import type { KeptBookRead } from '../src/vocab/book-read';
import { bookHoldsBlock, readBook, wordsInSentencesWith } from '../src/vocab/book-scan';
import { keepReadsIn } from '../src/vocab/kept-reads';

const SECTIONS = [['La casa de Rosa. Una casa.', 'Rosa vive aquí.'], ['Vino el gato.']];

/** The same book opened anew, as on another visit; `opened` counts the sections read. */
function openBook(sections = SECTIONS): { book: Book; opened: () => number } {
  let read = 0;
  return { book: { title: '', sectionCount: sections.length, textBlocks: async (i: number) => (read++, sections[i]!) } as unknown as Book, opened: () => read };
}

/** A device that keeps one read, copied as a database copies it. */
function device() {
  let kept: { key: string; read: KeptBookRead } | null = null;
  const place = {
    find: vi.fn(async (_: Book, language: string, splitting: string) => (kept?.key === `${language} ${splitting}` ? structuredClone(kept.read) : null)),
    keep: vi.fn(async (_: Book, language: string, splitting: string, read: KeptBookRead) => {
      kept = structuredClone({ key: `${language} ${splitting}`, read });
    }),
    drop: vi.fn(async () => {
      kept = null;
    }),
  };
  keepReadsIn(place);
  return place;
}

const isKept = (place: ReturnType<typeof device>, times = 1) => vi.waitFor(() => expect(place.keep).toHaveBeenCalledTimes(times), { timeout: 5000 });

afterEach(() => {
  keepReadsIn(null);
  setCorrections('es', null);
  setAnalyser('ko', null);
});

describe('the read of a book opened before', () => {
  it('is taken back without reading the book, and answers the same', async () => {
    const place = device();
    const first = await readBook({ book: openBook().book, language: 'es', splitting: 0 });
    await isKept(place);
    const again = openBook();
    const progress: number[] = [];
    const read = await readBook({ book: again.book, language: 'es', splitting: 0 }, (fraction) => progress.push(fraction));
    expect(again.opened()).toBe(0);
    expect(progress).toEqual([1]);
    expect(read.toKeep()).toEqual(first.toKeep());
    expect([...read.words]).toEqual([...first.words]);
    expect([...wordsInSentencesWith(read, 'gat')]).toEqual([...wordsInSentencesWith(first, 'gat')]);
    expect(bookHoldsBlock(again.book, ['Vino el gato.'])).toBe(true);
    expect(bookHoldsBlock(again.book, ['Vino el perro.'])).toBe(false);
  });

  it('is not used for another language, nor once the reader has corrected a word', async () => {
    const place = device();
    await readBook({ book: openBook().book, language: 'es', splitting: 0 });
    await isKept(place);
    const italian = openBook();
    await readBook({ book: italian.book, language: 'it', splitting: 0 });
    expect(italian.opened()).toBe(2);
    await isKept(place, 2);
    await readBook({ book: openBook().book, language: 'es', splitting: 0 });
    await isKept(place, 3);
    setCorrections('es', { joins: ['la casa'], splits: [], forms: [], names: [] });
    const corrected = openBook();
    const read = await readBook({ book: corrected.book, language: 'es', splitting: 0 });
    expect(corrected.opened()).toBe(2);
    expect(read.words.get('la casa')).toBe(1);
  });

  it('is dropped when the book is to be read again for something the key does not tell', async () => {
    const place = device();
    const { book, opened } = openBook();
    await readBook({ book, language: 'es', splitting: 0 });
    await isKept(place);
    await readBook({ book, language: 'es', splitting: 1 });
    expect(place.drop).toHaveBeenCalledTimes(1);
    expect(opened()).toBe(4);
    await isKept(place, 2);
  });
});

describe('a read that is not kept', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 1300));

  it('has a section that could not be read', async () => {
    const place = device();
    const book = { ...openBook().book, textBlocks: async (i: number) => (i === 1 ? Promise.reject(new Error('damaged')) : SECTIONS[i]!) } as Book;
    await readBook({ book, language: 'es', splitting: 0 });
    await settle();
    expect(place.keep).not.toHaveBeenCalled();
  });

  it('has a paragraph whose words the language pack had only guessed', async () => {
    const place = device();
    const analyser = (isSettled: (text: string) => boolean): Analyser => ({ tokenize: (text) => [{ text, isWord: true }], key: () => 'pack-1', isSettled });
    setAnalyser('ko', analyser((text) => text !== 'Vino el gato.'));
    await readBook({ book: openBook().book, language: 'ko', splitting: 0 });
    await settle();
    expect(place.keep).not.toHaveBeenCalled();
    setAnalyser('ko', analyser(() => true));
    await readBook({ book: openBook().book, language: 'ko', splitting: 0 });
    await isKept(place);
  });

  it('was made while the word splitting changed', async () => {
    const place = device();
    const book = { ...openBook().book, textBlocks: async (i: number) => (setCorrections('es', { joins: [`${i}`], splits: [], forms: [], names: [] }), SECTIONS[i]!) } as Book;
    await readBook({ book, language: 'es', splitting: 0 });
    await settle();
    expect(place.keep).not.toHaveBeenCalled();
  });
});
