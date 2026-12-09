/** @vitest-environment jsdom */
// R21 B (lucia-8, kasia-6): every Known figure sits on a strip of the book's chapters, the read ones filled, with a
// lens from the part it counts: one lit chapter at the chapter end and Practice's start, the whole strip in Vocabulary.
import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null), sectionIndex: signal(0), sectionLengths: signal(null), progress: signal(null) } };
});

const { stripOf } = await import('../src/app/chapter-strip');
const { updateReading } = await import('../src/app/book-reading');
const { KnownShareBar } = await import('../src/app/components/practice/KnownShareBar');
const { KnownTextShare } = await import('../src/app/components/vocab/KnownTextShare');
const { shelfReadText, shelfStrip } = await import('../src/app/shelf');
const { bookReading, cleanBookReading } = await import('../src/app/book-reading');
const { ChapterStrip } = await import('../src/app/components/ChapterStrip');

const chapter = (label: string, sectionIndex: number) => ({ label, location: { sectionIndex, fragment: null }, children: [] });
const book: Book = {
  title: 'Norske eventyr',
  author: 'Asbjørnsen',
  language: 'nb',
  toc: [chapter('Kapittel 1', 0), chapter('Kapittel 2', 1), chapter('Kapittel 3', 2), chapter('Kapittel 4', 3), chapter('Kapittel 5', 4)],
  sectionCount: 5,
  section: async () => ({ index: 0, html: '', css: '' }) as never,
  textBlocks: async () => [],
  resolve: () => null,
  close: () => {},
};

afterEach(cleanup);

describe('the chapter strip (R21 B)', () => {
  it("has one segment per chapter, the read ones filled, and the counted chapter lit", () => {
    updateReading(book, (entry) => ({ ...entry, read: ['0', '1'] }));
    const strip = stripOf(book, 2)!;
    expect(strip).toEqual({ chapters: 5, read: new Set([0, 1]), lit: 2 });
    expect(stripOf(book, null)?.lit).toBe(null);
    render(<KnownShareBar readiness={{ total: 10, known: 7, lately: 0, learning: 1, unknown: 2 }} strip={strip} />);
    const segments = [...document.querySelectorAll('.known-share .chapter-strip-row > i')];
    expect(segments.map((s) => (s.hasAttribute('data-lit') ? 'lit' : s.hasAttribute('data-read') ? 'read' : '-'))).toEqual(['read', 'read', 'lit', '-', '-']);
    // The lens widens from the lit segment to the whole bar under it.
    const lens = document.querySelector<HTMLElement>('.known-share .chapter-strip-lens')!;
    expect(lens.style.clipPath).toContain('* 0.4)');
    expect(lens.style.clipPath).toContain('* 0.6 - var(--strip-gap))');
    // The strip comes before the bar.
    expect(document.querySelector('.chapter-strip + .known-share-bar')).not.toBeNull();
  });

  it('spans the whole strip in Vocabulary', () => {
    render(<KnownTextShare known={0.77} before={null} strip={stripOf(book, null)} />);
    expect(document.querySelectorAll('.vt-share .chapter-strip-row > i')).toHaveLength(5);
    expect(document.querySelector('.vt-share [data-lit]')).toBeNull();
    expect(document.querySelector<HTMLElement>('.vt-share .chapter-strip-lens')!.style.clipPath).toMatch(/^polygon\(0% 0(px)?, 100% 0(px)?, 100% 100%, 0(px)? 100%\)$/);
  });

  it('is left out for a book of one chapter', () => {
    expect(stripOf({ ...book, title: 'Uno', toc: [chapter('Uno', 0)] }, 0)).toBe(null);
  });

  it('keeps the chapters with the book, so that the start page can draw them', () => {
    expect(cleanBookReading({ a: { read: ['0'], chapters: ['0', '1/0', 'x', '1/0', 2] } })).toEqual({ a: { read: ['0'], chapters: ['0', '1/0'] } });
  });
});

describe("a book on the start page (R21 B, kasia-6)", () => {
  const shelved = (story: number) => ({ id: 'Norske eventyr|Asbjørnsen', title: 'Norske eventyr', author: 'Asbjørnsen', language: 'nb', sectionIndex: 1, scrollFraction: 0, openedAt: 1, story }) as never;

  it('says "Under 1% read" once begun, until 1% is read', () => {
    bookReading.value = {};
    expect(shelfReadText(shelved(0))).toBe('0% read');
    expect(shelfReadText(shelved(0.004))).toBe('Under 1% read');
    expect(shelfReadText(shelved(0.0101))).toBe('1% read');
  });

  it("draws the book's chapters with the first one read, no lens", () => {
    bookReading.value = { 'Norske eventyr|Asbjørnsen': { read: ['0'], chapters: Array.from({ length: 29 }, (_, i) => String(i)) } };
    const strip = shelfStrip(shelved(0.004))!;
    expect(strip.chapters).toBe(29);
    expect([...strip.read]).toEqual([0]);
    render(<ChapterStrip strip={strip} lens={false} />);
    expect(document.querySelectorAll('.chapter-strip-row > i')).toHaveLength(29);
    expect(document.querySelectorAll('.chapter-strip-row > i[data-read]')).toHaveLength(1);
    expect(document.querySelector('.chapter-strip-lens')).toBeNull();
  });

  it('keeps the plain bar for a book whose chapters are not kept yet', () => {
    bookReading.value = { 'Norske eventyr|Asbjørnsen': { read: [] } };
    expect(shelfStrip(shelved(0.2))).toBe(null);
  });
});
