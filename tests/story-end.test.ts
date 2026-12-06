/**
 * Where a book's story ends (story RK3): before the back matter after it, found with marks like those that leave
 * text out of the book's words (PR 215): Gutenberg's licence, credits, "Sobre este libro". An afterword stays.
 */
import { describe, expect, it, vi } from 'vitest';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { openEpub } from '../src/epub/epub';
import { findStoryEnd, isBackMatter } from '../src/reader/story-end';
import type { Book } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

function bookOf(...sections: string[]): Pick<Book, 'sectionCount' | 'section'> {
  return { sectionCount: sections.length, section: async (i: number) => ({ html: sections[i] ?? '' }) as Awaited<ReturnType<Book['section']>> };
}

const CHAPTER = '<h2>Capítulo I</h2><p>Era una casa muy vieja, con un jardín grande y un perro que dormía al sol.</p>';
const CREDITS =
  '<h1>Sobre este libro</h1><p>Los cuentos vienen de African Storybook (https://africanstorybook.org/).</p><ul><li>Licencia: CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).</li></ul>';
const AFTERWORD = '<h2>Epílogo</h2><p>Escribí este libro en un verano largo, pensando en mi abuela y en su casa.</p>';

function element(html: string): Element {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

describe('where the story ends', () => {
  it('ends before credits under a heading that says so', async () => {
    expect(await findStoryEnd(bookOf(CHAPTER, CHAPTER, CREDITS))).toEqual({ sectionIndex: 2, textOffset: 0, share: 0 });
  });

  it('runs to the end of the file when nothing after the story is back matter, an afterword included', async () => {
    expect(await findStoryEnd(bookOf(CHAPTER, CHAPTER, AFTERWORD))).toBeNull();
    expect(isBackMatter(element(AFTERWORD))).toBe(false);
  });

  it("ends where Project Gutenberg's licence starts in the last chapter's file", async () => {
    const last = `${CHAPTER}<section id="pg-footer"><p>End of the Project Gutenberg EBook. This eBook is for the use of anyone anywhere.</p></section>`;
    const end = await findStoryEnd(bookOf(CHAPTER, last));
    expect(end?.sectionIndex).toBe(1);
    expect(end!.textOffset).toBeGreaterThan(0);
    expect(end!.share).toBeGreaterThan(0.2);
    expect(end!.share).toBeLessThan(0.7);
  });

  it('takes a page full of licences and addresses for back matter, without a heading', () => {
    expect(isBackMatter(element('<p>CC BY 4.0 https://a.org/x https://b.org/y Licence: Creative Commons.</p>'))).toBe(true);
  });

  it('finds the end of the Spanish starter before "Sobre este libro"', async () => {
    const starter = STARTER_BOOKS.find((b) => b.language === 'es')!;
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${starter.file}`)).buffer);
    const end = await findStoryEnd(book);
    expect(end).not.toBeNull();
    expect(book.toc.find((entry) => entry.location?.sectionIndex === end!.sectionIndex)?.label).toBe('Sobre este libro');
  });
});
