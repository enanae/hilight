import { describe, expect, it } from 'vitest';
import { chapterNamer, chapterText, dayChaptersText } from '../src/app/chapter-names';
import type { TocItem } from '../src/types';

const entry = (label: string, sectionIndex: number): TocItem => ({ label, location: { sectionIndex, fragment: null }, children: [] });
const TOC = [entry('Cuentos', 0), entry('¡Me gusta leer!', 1), entry('El fuego', 2), entry('La decisión', 5)];

describe('chapter names (story VT3)', () => {
  it("numbers the story's chapters, leaving out what comes before the story", () => {
    const name = chapterNamer(TOC, ['1', '2', '3']);
    expect(name(0)).toBeNull();
    expect(name(1)).toEqual({ number: 1, title: '¡Me gusta leer!' });
    expect(name(4)).toEqual({ number: 2, title: 'El fuego' });
    expect(chapterText(name(5)!)).toBe('Chapter 3 · La decisión');
  });

  it('gives no number before the story is known: the title alone, never "Chapter 2" for the first chapter after a title page', () => {
    const name = chapterNamer(TOC, null);
    expect(name(1)).toEqual({ number: null, title: '¡Me gusta leer!' });
    expect(chapterText(name(1)!)).toBe('¡Me gusta leer!');
    expect(dayChaptersText(name(1), name(2), name(2))).toBe('El fuego');
  });

  it('names no chapter in a file where several begin (tales collected in one file), but counts it among the chapters', () => {
    const name = chapterNamer([entry('Peter Rabbit', 1), entry('Jemima Puddle-Duck', 1), entry('Tom Kitten', 2)], ['0', '1', '2']);
    expect(name(1)).toBeNull();
    expect(name(2)).toEqual({ number: 3, title: 'Tom Kitten' });
    expect(name.chapters).toHaveLength(3);
  });

  it("says a day's reading in one chapter or several", () => {
    const c = (number: number, title: string) => ({ number, title });
    expect(dayChaptersText(c(10, 'La decisión'), c(10, 'La decisión'), c(10, 'La decisión'))).toBe('Chapter 10 · La decisión');
    expect(dayChaptersText(c(5, 'A'), c(9, 'Tom, el vendedor de plátanos'), c(9, 'Tom, el vendedor de plátanos'))).toBe('Chapters 5 to 9 · last read: Tom, el vendedor de plátanos');
    expect(chapterText(c(4, '4'))).toBe('Chapter 4');
  });
});

describe("a chapter title that starts with the chapter's own number", () => {
  it('says the number once', () => {
    expect(chapterText({ number: 1, title: '1 El niño que vivió' })).toBe('Chapter 1 · El niño que vivió');
    expect(chapterText({ number: 3, title: '3. Le départ' })).toBe('Chapter 3 · Le départ');
    expect(chapterText({ number: 1, title: '10 Halloween' })).toBe('Chapter 1 · 10 Halloween');
    expect(chapterText({ number: 2, title: '2001' })).toBe('Chapter 2 · 2001');
  });
});
