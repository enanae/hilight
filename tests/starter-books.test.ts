/** The starter books shipped in public/starters/ (plan D1): each opens, has text, and is in its language. */
import { describe, expect, it, vi } from 'vitest';
import { bookChapters } from '../src/app/book-chapters';
import { storyChars } from '../src/app/story-share';
import { findStoryEnd } from '../src/reader/story-end';
import { findStoryStart } from '../src/reader/story-start';
import { levelStartingAt, STARTER_BOOKS, storyCount } from '../src/app/starter-books';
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

  // No dictionary has a word typed with a letter of another alphabet that looks the same ("Кому" with a Latin K, 25 Dec 2026).
  it.each(STARTER_BOOKS.map((book) => [book.file, book] as const))('%s has no word with both Latin and Cyrillic letters', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    const words: string[] = [];
    for (let i = 0; i < book.sectionCount; i++) words.push(...((await book.textBlocks(i)).join(' ').match(/\p{L}+/gu) ?? []));
    expect(words.filter((word) => /\p{sc=Latin}/u.test(word) && /\p{sc=Cyrillic}/u.test(word))).toEqual([]);
  });

  // The start page says "4 of 29 stories read", so the number must be the book's own.
  it.each(STARTER_BOOKS.filter((book) => storyCount(book)).map((book) => [book.file, book] as const))('%s has as many stories as the start page says', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    const [start, end] = await Promise.all([findStoryStart(book, starter.language), findStoryEnd(book)]);
    const lengths: number[] = [];
    for (let i = 0; i < book.sectionCount; i++) lengths.push((await book.textBlocks(i)).join('').length);
    expect(bookChapters(book.toc, lengths, storyChars(lengths, { start: start ?? 'file', end: end ?? 'file' }))).toHaveLength(storyCount(starter)!);
  });

  // The free book opens at its first line (interviews, 24 Dec 2026): Thai marks no sentence ends, and opened on its title page.
  it.each(STARTER_BOOKS.filter((book) => storyCount(book)).map((book) => [book.file, book] as const))('%s opens past its title page, at its first story', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    expect(await findStoryStart(book, starter.language)).toMatchObject({ sectionIndex: 1, textOffset: 0 });
  });

  // Contents puts "Reading level 2" above the first story of level 2, so it must be the level that the story's own page names.
  it.each(STARTER_BOOKS.filter((book) => book.levels).map((book) => [book.file, book] as const))('%s has its levels in Contents where its pages name them', async (_file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    const named: number[] = [];
    // Past the title page; the second line of a story's page is its level ("Nivel 1", "第 1 級").
    for (let i = 1; i <= storyCount(starter)!; i++) named.push(Number((await book.textBlocks(i))[1]?.match(/\d+/)?.[0]));
    const inContents = named.map((_, story) => levelStartingAt(book, story));
    expect(inContents).toEqual(named.map((level, story) => (level === named[story - 1] ? null : level)));
  });
});
