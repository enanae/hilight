/** The starter books shipped in public/starters/ (plan D1): each opens, has text, and is in its language. */
import { describe, expect, it, vi } from 'vitest';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { appLanguage, LANGUAGES } from '../src/app/state';
import { openEpub } from '../src/epub/epub';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

/** Files whose label names another language (the preface's); the app opens them in the catalogue's language (openStarterBook). */
const LABELLED_OTHERWISE: Record<string, string> = { 'fr.epub': 'en' };

describe('the starter books', () => {
  it('have at most one book per language, each a language HiLight lists', () => {
    const languages = STARTER_BOOKS.map((book) => book.language);
    expect(new Set(languages).size).toBe(languages.length);
    for (const code of languages) expect(LANGUAGES.map((l) => l.code)).toContain(code);
  });

  it.each(STARTER_BOOKS.map((book) => [book.file, book] as const))('%s opens in its language, with text', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    expect(appLanguage(book.language)).toBe(LABELLED_OTHERWISE[starter.file] ?? starter.language);
    expect(book.title.toLowerCase()).toContain(starter.title.toLowerCase());
    let text = '';
    for (let i = 0; i < book.sectionCount && text.length < 2000; i++) text += (await book.textBlocks(i)).join(' ');
    expect(text.length).toBeGreaterThan(2000);
  });
});
