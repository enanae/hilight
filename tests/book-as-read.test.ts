/** What the slip says after a book's first opening (story O2), and the titles readers give their books. */
import { describe, expect, it } from 'vitest';
import { assumedSlip, type AsRead } from '../src/app/book-as-read';
import { looksLikeFileName, takeBackChapterTitle, nameBook, titleInside, titleOf } from '../src/app/book-titles';
import type { Book } from '../src/types';

const START = { sectionIndex: 3, textOffset: 0, share: 0, label: 'Capítulo I', skippedChars: [1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 1500] };
const read = (more: Partial<AsRead>): AsRead => ({ language: 'es', source: 'tag', tag: 'es', start: null, ...more });

describe('the slip after a first opening', () => {
  it('says the language and the place, when HiLight chose both', () => {
    expect(assumedSlip(read({ source: 'words', tag: 'en', start: START }), 1500)).toEqual({
      message: 'Opened the book in Spanish at Capítulo I.',
      detail: 'Skipped the 9 pages before it. The file is marked as English, but the text looks like Spanish.',
      bookWords: 'Capítulo I',
    });
  });

  it('says only what differs from the file', () => {
    expect(assumedSlip(read({ start: START }), 1500)).toEqual({ message: 'Opened the book at Capítulo I.', detail: 'Skipped the 9 pages before it.', bookWords: 'Capítulo I' });
    expect(assumedSlip(read({ start: { ...START, label: '¡Me gusta leer!' } }), 1500)?.message).toBe('Opened the book at ¡Me gusta leer!');
    expect(assumedSlip(read({ source: 'script', tag: 'en' }), 1500)).toEqual({ message: 'Opened the book in Spanish.', detail: 'The file is marked as English, but the text looks like Spanish.' });
    expect(assumedSlip(read({ source: 'current', tag: null }), 1500)).toEqual({ message: 'Opened the book in Spanish.', detail: 'HiLight could not tell from the file which language the book is in, so it used the language you have set.' });
    expect(assumedSlip(read({ start: { ...START, label: null, skippedChars: [200] } }), 1500)).toEqual({ message: 'Opened the book where the story starts.', detail: 'Skipped the page before it.' });
  });

  it('never prints a label that names no language (a book whose field read "undefined")', () => {
    for (const tag of ['undefined', 'xx', 'zzz', 'und']) {
      const slip = assumedSlip(read({ source: 'words', tag, start: { ...START, label: null, skippedChars: [200] } }), 1500);
      expect(slip?.detail).toBe('Skipped the page before it. HiLight could not tell from the file which language the book is in, so it guessed from the text.');
    }
    expect(assumedSlip(read({ source: 'words', tag: 'gd' }), 1500)?.detail).toBe('The file is marked as Scottish Gaelic, but the text looks like Spanish.');
  });

  it('counts the pages passed over in the reader’s pages, as Contents does: skippedPages(), each section at least one', () => {
    expect(assumedSlip(read({ start: START }), 600)?.detail).toBe('Skipped the 27 pages before it.');
    expect(assumedSlip(read({ start: { ...START, skippedChars: [40, 40] } }), 600)?.detail).toBe('Skipped the 2 pages before it.');
  });

  it('is not shown when nothing differs', () => {
    expect(assumedSlip(read({}), 1500)).toBeNull();
    // A pasted text in the language being learned is no news, however the language was found; another language is.
    expect(assumedSlip(read({ source: 'current', pastedWhileLearning: 'es' }), 1500)).toBeNull();
    expect(assumedSlip(read({ source: 'words', pastedWhileLearning: 'nb' }), 1500)).toEqual({ message: 'The text was opened in Spanish, because it looks like Spanish.', detail: '' });
    expect(assumedSlip(read({ language: 'ja', source: 'unlike', pastedWhileLearning: 'ja' }), 1500)).toEqual({
      message: 'This text does not look like Japanese, so you cannot look up the words in it.',
      detail: expect.stringMatching(/^To choose the language of the text, (tap|click) Change\.$/),
    });
    expect(assumedSlip(read({ source: 'remembered' }), 1500)).toBeNull();
  });
});

describe('a book’s title', () => {
  const book = { title: 'raton_perez_coloma', author: 'Luis Coloma' };

  it('is only its file’s name when it is joined by underscores, or one word in small letters that is the name itself', () => {
    expect(looksLikeFileName('raton_perez_coloma', 'x.epub')).toBe(true);
    expect(looksLikeFileName('raton-perez', 'raton-perez.epub')).toBe(true);
    expect(looksLikeFileName('raton-perez', 'x.epub')).toBe(false);
    expect(looksLikeFileName('Ratón Pérez', 'raton.epub')).toBe(false);
  });

  it('is then the first heading on its title page', async () => {
    const pages = ['<h1>Ratón Pérez</h1><p>Cuento infantil</p>'];
    const epub = { ...book, sectionCount: 1, section: async (i: number) => ({ html: pages[i] }) } as unknown as Book;
    expect(await titleInside(epub, 'raton_perez_coloma.epub')).toBe('Ratón Pérez');
    expect(await titleInside({ ...epub, title: 'Ratón Pérez' } as Book, 'x.epub')).toBeNull();
  });

  /** A book of two chapters whose file is named after it, as a shop or library names it. */
  const wellNamed = (title: string, chapter: string) =>
    ({ title, author: 'A. Forfatter', sectionCount: 2, section: async (i: number) => ({ html: `<h1>${[title, chapter][i]}</h1>` }) }) as unknown as Book;

  it.each([
    ['La maison au bout du quai', 'La soupe'],
    ['Heidi', 'Beim Großvater'],
    ['默读', '第二章'],
  ])('is its own when the file is named after it (%s), never that of its second chapter', async (title, chapter) => {
    const epub = wellNamed(title, chapter);
    expect(looksLikeFileName(title, `${title}.epub`)).toBe(false);
    expect(await titleInside(epub, `${title}.epub`)).toBeNull();
  });

  it('is given back to a book that was named after its second chapter, but not in place of the reader’s own', async () => {
    const epub = wellNamed('La maison au bout du quai', 'La soupe');
    nameBook(epub, 'La soupe');
    await takeBackChapterTitle(epub, 'La maison au bout du quai.epub');
    expect(titleOf(epub)).toBe('La maison au bout du quai');
    nameBook(epub, 'Odile');
    await takeBackChapterTitle(epub, 'La maison au bout du quai.epub');
    expect(titleOf(epub)).toBe('Odile');
  });

  it('is the one the reader gave it, shown in place of its own; an empty one gives the book its own back', () => {
    nameBook(book, '  Ratón   Pérez ');
    expect(titleOf(book)).toBe('Ratón Pérez');
    nameBook(book, '');
    expect(titleOf(book)).toBe('raton_perez_coloma');
  });
});
