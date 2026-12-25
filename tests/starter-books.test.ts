/** The starter books shipped in public/starters/ (plan D1): each opens, has text, and is in its language. */
import { describe, expect, it, vi } from 'vitest';
import { bookChapters } from '../src/app/book-chapters';
import { storyChars } from '../src/app/story-share';
import { findStoryEnd } from '../src/reader/story-end';
import { findStoryStart } from '../src/reader/story-start';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { appLanguage, LANGUAGES } from '../src/app/state';
import { openEpub } from '../src/epub/epub';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

/** Files whose label names another language (the preface's); the app opens them in the catalogue's language (openStarterBook). */
const LABELLED_OTHERWISE: Record<string, string> = {};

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

  // The start page says "4 of 29 stories read", so the number must be the book's own.
  it.each(STARTER_BOOKS.filter((book) => book.stories).map((book) => [book.file, book] as const))('%s has as many stories as the start page says', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    const [start, end] = await Promise.all([findStoryStart(book, starter.language), findStoryEnd(book)]);
    const lengths: number[] = [];
    for (let i = 0; i < book.sectionCount; i++) lengths.push((await book.textBlocks(i)).join('').length);
    expect(bookChapters(book.toc, lengths, storyChars(lengths, { start: start ?? 'file', end: end ?? 'file' }))).toHaveLength(starter.stories!);
  });

  // The free book opens at its first line (interviews, 24 Dec 2026): Thai marks no sentence ends, and opened on its title page.
  it.each(STARTER_BOOKS.filter((book) => book.stories).map((book) => [book.file, book] as const))('%s opens past its title page, at its first story', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    expect(await findStoryStart(book, starter.language)).toMatchObject({ sectionIndex: 1, textOffset: 0 });
  });
});
