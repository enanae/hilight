import { describe, expect, it } from 'vitest';
import { bookChapters, chapterKeyOf } from '../src/app/book-chapters';
import { chapterNamer, chapterText } from '../src/app/chapter-names';
import type { TocItem } from '../src/types';

const at = (label: string, sectionIndex: number, children: TocItem[] = [], fragment: string | null = null): TocItem => ({ label, location: { sectionIndex, fragment }, children });
const heading = (label: string, children: TocItem[]): TocItem => ({ label, location: null, children });
const lengths = (count: number, each = 1000) => Array.from({ length: count }, () => each);
const whole = (count: number, each = 1000) => ({ start: 0, end: count * each });

/** Like Ane's Spanish Harry Potter: the cover, then the book's title holding its 17 chapters, then the credits. */
const titles = Array.from({ length: 17 }, (_, i) => `${i + 1} Capítulo ${i + 1}`);
const POTTER = [at('Cubierta', 0), at('Harry Potter y la Piedra Filosofal', 1, titles.map((title, i) => at(title, i + 2))), at('Créditos', 19)];

describe("the book's chapters, as Contents lists them", () => {
  it('finds the 17 chapters under the book title, leaving out the cover and the credits', () => {
    const chapters = bookChapters(POTTER, lengths(20), whole(20));
    expect(chapters).toHaveLength(17);
    expect(chapters[0]).toBe('1/0');
    expect(chapters[16]).toBe('1/16');
  });

  it("names a sentence's chapter by its number among those 17, and the cover by none", () => {
    const name = chapterNamer(POTTER, bookChapters(POTTER, lengths(20), whole(20)));
    expect(name(0)).toBeNull();
    expect(chapterText(name(2)!)).toBe('Chapter 1 · Capítulo 1');
    expect(name(18)).toEqual({ number: 17, title: '17 Capítulo 17' });
  });

  it('finds the same chapters before the text is measured, named by their titles with no number yet', () => {
    expect(chapterNamer(POTTER, null)(18)).toEqual({ number: null, title: '17 Capítulo 17' });
  });

  it('counts the chapters of every part, under parts with or without a page of their own', () => {
    const toc = [at('Part One', 0, [at('I', 1), at('II', 2)]), heading('Part Two', [at('III', 3), at('IV', 4), at('V', 5)])];
    expect(bookChapters(toc, lengths(6), whole(6))).toEqual(['0/0', '0/1', '1/0', '1/1', '1/2']);
  });

  it('keeps a flat Contents as it is', () => {
    const toc = [at('Uno', 0), at('Dos', 1), at('Tres', 2)];
    expect(bookChapters(toc, lengths(3), whole(3))).toEqual(['0', '1', '2']);
  });

  it("keeps chapters whose sections are parts of one file (a chapter's own headings)", () => {
    const toc = [at('One', 0, [at('1.1', 0, [], 'a'), at('1.2', 0, [], 'b')]), at('Two', 1, [at('2.1', 1, [], 'a'), at('2.2', 1, [], 'b')])];
    expect(bookChapters(toc, lengths(2), whole(2))).toEqual(['0', '1']);
  });

  it('does not go down into an entry that holds only a small part of the story (notes at the end)', () => {
    const toc = [at('Uno', 0), at('Dos', 1), at('Tres', 2), at('Notas', 3, [at('Nota 1', 3), at('Nota 2', 4)])];
    expect(bookChapters(toc, [1000, 1000, 1000, 100, 100], whole(5))).toEqual(['0', '1', '2', '3']);
  });

  it('leaves out entries before the story starts', () => {
    const toc = [at('Title page', 0), at('Uno', 1), at('Dos', 2)];
    expect(bookChapters(toc, lengths(3), { start: 1000, end: 3000 })).toEqual(['1', '2']);
  });

  it('finds the chapter a Contents entry is in', () => {
    expect(chapterKeyOf(['1/0', '1/1'], '1/1')).toBe('1/1');
    expect(chapterKeyOf(['1/0', '1/1'], '1/1/3')).toBe('1/1');
    expect(chapterKeyOf(['1/0', '1/1'], '1/10')).toBeNull();
    expect(chapterKeyOf(['1/0', '1/1'], '0')).toBeNull();
  });
});
