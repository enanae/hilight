/** @vitest-environment jsdom */
// An earlier page to read again (Reading log, version 28): which sessions offer one, which page of a session it is,
// and how it is found in the book.
import { beforeEach, describe, expect, it } from 'vitest';
import { EARLIER_AFTER_MS, hardestPage, hardestSittings, paragraphsOf, type PageSentence } from '../src/diary/earlier-page';
import type { Sitting } from '../src/diary/sittings';
import { hasItsBook, pageAfter } from '../src/app/earlier-page';
import { bookIdOf } from '../src/app/diary';
import { shownBook } from '../src/app/state';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const NOW = new Date(2026, 11, 28).getTime();
const HARD = ['relojero', 'taller', 'polvo', 'aceite'];
const looked = (words: string[]) => words.map((word) => ({ word, looked: true as const }));

const BOOK = {
  title: 'El reloj',
  author: 'Ana',
  toc: [],
  textBlocks: async (section: number) =>
    [
      ['Capítulo uno', 'Marta vivía en una casa pequeña.', 'El relojero abrió el taller. Había polvo y aceite.', 'Luego fueron a comer.'],
      ['Capítulo dos', 'Era de noche.', 'El relojero dormía.'],
    ][section]!,
} as unknown as Book;

let made = 0;
const session = (extra: Partial<Sitting> = {}): Sitting => ({
  id: `s${made++}`,
  language: 'es',
  book: bookIdOf(BOOK),
  title: 'El reloj',
  start: NOW - 2 * EARLIER_AFTER_MS,
  end: NOW - 2 * EARLIER_AFTER_MS,
  startSection: 0,
  endSection: 0,
  read: 200,
  words: looked(HARD),
  firstLine: 'Marta vivía en una casa pequeña.',
  lastLine: 'Luego fueron a comer.',
  ...extra,
});

const textOf = (page: Awaited<ReturnType<typeof pageAfter>>) => page?.paragraphs.map((pieces) => pieces.map(({ text }) => text).join(''));

describe('which sessions offer a page', () => {
  it('puts the one with the most look-ups for the words read first', () => {
    const [easier, harder] = [session({ read: 1000 }), session({ read: 100 })];
    expect(hardestSittings([easier, harder], NOW)).toEqual([harder, easier]);
  });

  it('leaves out one from the last two weeks, one with little read, and one with few words looked up', () => {
    expect(hardestSittings([session({ end: NOW - EARLIER_AFTER_MS + 1 }), session({ read: 99 }), session({ read: undefined }), session({ words: looked(HARD.slice(2)) })], NOW)).toEqual([]);
  });
});

describe('which page of a session', () => {
  const sentence = (paragraph: number, ...words: string[]): PageSentence => ({ paragraph, pieces: words.map((word) => ({ text: word, word })) });
  const easy = (paragraph: number) => sentence(paragraph, ...Array.from({ length: 60 }, () => 'casa'));

  it('is where the most different words were looked up', () => {
    const hard = sentence(2, ...HARD, ...Array.from({ length: 60 }, () => 'casa'));
    expect(hardestPage([easy(0), sentence(1, 'polvo', 'polvo', 'polvo'), easy(1), hard, easy(3)], new Set(HARD))).toEqual([hard]);
  });

  it('is none when no page has three of them', () => {
    expect(hardestPage([sentence(0, 'polvo', 'polvo', 'aceite')], new Set(HARD))).toBeNull();
  });

  it('keeps its paragraphs', () => {
    expect(paragraphsOf([sentence(4, 'a'), sentence(4, 'b'), sentence(5, 'c')]).map((pieces) => pieces.map(({ text }) => text))).toEqual([['a', 'b'], ['c']]);
  });
});

describe('a page found in the book', () => {
  beforeEach(async () => {
    await vocabulary.load('es');
    shownBook.value = BOOK;
  });

  it('has the text the session went through, and the words looked up in it', async () => {
    const page = await pageAfter([session()], null);
    expect(textOf(page)).toEqual(['Marta vivía en una casa pequeña.', 'El relojero abrió el taller. Había polvo y aceite.', 'Luego fueron a comer.']);
    expect([...page!.lookedUp]).toEqual(HARD);
  });

  it('goes on into the next chapter, without the name of the chapter', async () => {
    const page = await pageAfter([session({ endSection: 1, lastLine: 'El relojero dormía.' })], null);
    expect(textOf(page)).toHaveLength(5);
    expect(textOf(page)).not.toContain('Capítulo dos');
  });

  it('skips a session whose lines are no longer in the book, and goes round', async () => {
    const [first, gone, last] = [session(), session({ firstLine: 'Otra edición.' }), session()];
    const all = [first, gone, last];
    expect((await pageAfter(all, first))?.sitting).toBe(last);
    expect((await pageAfter(all, last))?.sitting).toBe(first);
    expect(await pageAfter([gone], null)).toBeNull();
  });

  it('is not offered when the book is not on the device', () => {
    expect(hasItsBook(session())).toBe(true);
    shownBook.value = null;
    expect(hasItsBook(session())).toBe(false);
  });
});
