// "Show in book" on a word's page takes the reader to the word and marks it (src/reader/reader.ts, revealWord): the mark
// stays until the reader's next press on the page, or until another word is shown.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { wordSpans } from '../src/reader/highlighter';
import { createReader, type Reader } from '../src/reader/reader';
import type { Book } from '../src/types';
import { createVocabulary } from '../src/vocab/vocabulary';

const CHAPTERS = ['<p>El gato duerme. El gato come.</p>', '<p>La casa es grande.</p>'];
const book = (): Book => ({
  title: 'Cuentos',
  author: '',
  language: 'es',
  toc: [],
  sectionCount: CHAPTERS.length,
  section: async (index) => ({ index, html: CHAPTERS[index]!, css: '' }),
  textBlocks: async (index) => [CHAPTERS[index]!.replace(/<[^>]*>/g, '')],
  resolve: () => null,
  close: () => {},
});

let reader: Reader;
let scroller: HTMLElement;
let detach: () => void;

const spans = () => wordSpans(scroller.firstElementChild!.shadowRoot!.querySelector<HTMLElement>('.book-content')!);
/** The marked words, each by its place among the words of the chapter. */
const found = () => spans().flatMap((span, at) => (span.classList.contains('hl-found') ? [`${span.textContent} ${at}`] : []));

beforeEach(async () => {
  document.body.innerHTML = '<div><div></div></div>';
  scroller = document.body.firstElementChild as HTMLElement;
  reader = createReader({ vocabulary: createVocabulary(), onDefine: () => {} });
  detach = reader.mount({ scroller, host: scroller.firstElementChild as HTMLElement });
  await reader.open(book(), 'es');
});

afterEach(() => detach());

describe('a word shown in the book', () => {
  it('is marked where it was met, and another shown after it takes the mark', async () => {
    await reader.revealWord({ sectionIndex: 0, word: 'gato', nth: 1 });
    expect(found()).toEqual(['gato 4']);
    await reader.revealWord({ sectionIndex: 0, word: 'come', nth: 0 });
    expect(found()).toEqual(['come 5']);
  });

  it('is found in another chapter, and its mark goes at the next press on the page', async () => {
    await reader.revealWord({ sectionIndex: 1, word: 'casa', nth: 0 });
    expect(reader.sectionIndex.value).toBe(1);
    expect(found()).toEqual(['casa 1']);
    scroller.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(found()).toEqual([]);
  });

  it('is its first place when it is printed fewer times than asked for, and no word is marked when it is not there', async () => {
    await reader.revealWord({ sectionIndex: 0, word: 'gato', nth: 7 });
    expect(found()).toEqual(['gato 1']);
    await reader.revealWord({ sectionIndex: 1, word: 'gato', nth: 0 });
    expect(found()).toEqual([]);
  });
});

describe('moving by chapter', () => {
  it('goes to the next and the previous chapter, one step for presses made while one is loading', async () => {
    await Promise.all([reader.nextSection(), reader.nextSection()]);
    expect(reader.sectionIndex.value).toBe(1);
    await reader.nextSection();
    expect(reader.sectionIndex.value).toBe(1);
    await reader.previousSection();
    expect(reader.sectionIndex.value).toBe(0);
  });
});
