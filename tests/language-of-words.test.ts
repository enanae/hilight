/** A book's language told by its common words (story O2), for books in the Latin alphabet whose label is wrong or missing. */
import { describe, expect, it, vi } from 'vitest';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { openEpub } from '../src/epub/epub';
import { languageOfWords } from '../src/text/language-of-words';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const LATIN = ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'sv', 'fi', 'pl'];

describe('the language of a text by its common words', () => {
  it.each(STARTER_BOOKS.filter((book) => LATIN.includes(book.language)).map((book) => [book.language, book.file] as const))('is %s for the %s starter book', async (language, file) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${file}`)).buffer);
    // As the app samples a book (actions.ts): from the middle of a section, past its front matter.
    const parts: string[] = [];
    for (let i = 0; i < book.sectionCount; i++) {
      const text = (await book.textBlocks(i)).join(' ');
      parts.push(text.slice(text.length / 2, text.length / 2 + 1000));
    }
    expect(languageOfWords(parts.join(' '))).toBe(language);
  });

  it('is not told from a short sample', () => {
    expect(languageOfWords('Era un día de lluvia en la ciudad.')).toBeNull();
  });

  it('is not told between Danish and Norwegian, which share their common words', () => {
    const sample = 'Han var en gang en mann som hadde en sønn, og den sønnen var ikke så stor. Det var i den tid da han kom hjem. '.repeat(4);
    expect(languageOfWords(sample)).not.toBe('da');
  });

  it('tells Turkish stored with separate marks and printed in capitals', () => {
    // Its common words here all carry a mark or a capital İ.
    const sample = 'Kedi çok yorgundu. İçin çok soğuktu, değil sıcak. Köpek gibi titriyordu, çok uyumak istiyordu. '.repeat(4);
    expect(languageOfWords(sample.normalize('NFD'))).toBe('tr');
    expect(languageOfWords(sample.toLocaleUpperCase('tr'))).toBe('tr');
  });
});
