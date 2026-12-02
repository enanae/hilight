/** The starter books shipped in public/starters/ (plan D1): each opens, has text, and is in its language. */
import { describe, expect, it, vi } from 'vitest';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { appLanguage, LANGUAGES } from '../src/app/state';
import { openEpub } from '../src/epub/epub';
import type { Book } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

/** Words that show English text: common in English, rare in the starter books' languages. */
const ENGLISH = /\b(the|and|with|which|this|you)\b/gi;

async function allText(file: string): Promise<{ book: Book; sections: string[] }> {
  const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${file}`)).buffer);
  const sections: string[] = [];
  for (let i = 0; i < book.sectionCount; i++) sections.push((await book.textBlocks(i)).join('\n'));
  return { book, sections };
}

describe('the starter books', () => {
  it('have at most one book per language, each a language HiLight lists', () => {
    const languages = STARTER_BOOKS.map((book) => book.language);
    expect(new Set(languages).size).toBe(languages.length);
    for (const code of languages) expect(LANGUAGES.map((l) => l.code)).toContain(code);
  });

  describe.each(STARTER_BOOKS.map((book) => [book.file, book] as const))('%s', (file, starter) => {
    it('opens in its language, with text', async () => {
      const { book, sections } = await allText(file);
      expect(appLanguage(book.language)).toBe(starter.language);
      expect(book.title.toLowerCase()).toContain(starter.title.toLowerCase());
      expect(sections.join(' ').length).toBeGreaterThan(2000);
    });

    it('starts on its first story: one story per chapter, each named in the contents', async () => {
      const { book, sections } = await allText(file);
      expect(book.toc).toHaveLength(book.sectionCount);
      book.toc.forEach((entry, i) => {
        expect(entry.location).toEqual({ sectionIndex: i, fragment: null });
        // The chapter opens on the story's title (a book of one story is named by the book's).
        if (book.sectionCount > 1) expect(sections[i]!.replace(/\s+/g, ' ')).toContain(entry.label);
      });
    });

    it('holds no Project Gutenberg notice or licence, and no English notes', async () => {
      const { sections } = await allText(file);
      const text = sections.join('\n');
      expect(text).not.toMatch(/gutenberg/i);
      if (starter.language !== 'en') expect(text.match(ENGLISH)?.length ?? 0).toBeLessThan(10);
    });
  });
});
