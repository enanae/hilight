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

  it('counts every top-level entry before the story is known', () => {
    expect(chapterNamer(TOC, null)(1)?.number).toBe(2);
  });

  it('names no chapter in a file where several begin (tales collected in one file)', () => {
    const name = chapterNamer([entry('Peter Rabbit', 1), entry('Jemima Puddle-Duck', 1), entry('Tom Kitten', 2)], null);
    expect(name(1)).toBeNull();
    expect(name(2)).toEqual({ number: 3, title: 'Tom Kitten' });
  });

  it("says a day's reading in one chapter or several", () => {
    const c = (number: number, title: string) => ({ number, title });
    expect(dayChaptersText(c(10, 'La decisión'), c(10, 'La decisión'), c(10, 'La decisión'))).toBe('Chapter 10 · La decisión');
    expect(dayChaptersText(c(5, 'A'), c(9, 'Tom, el vendedor de plátanos'), c(9, 'Tom, el vendedor de plátanos'))).toBe('Chapters 5 to 9 · last read: Tom, el vendedor de plátanos');
    expect(chapterText(c(4, '4'))).toBe('Chapter 4');
  });
});
