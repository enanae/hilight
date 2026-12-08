import { describe, expect, it } from 'vitest';
import { chapterNumbers } from '../src/app/components/TocPanel';
import type { EntryFacts } from '../src/app/contents';
import type { TocItem } from '../src/types';

const item = (label: string, children: TocItem[] = []): TocItem => ({ label, href: '', location: { sectionIndex: 0, fragment: null }, children }) as unknown as TocItem;
const facts = (kinds: Record<string, EntryFacts['kind']>) =>
  new Map(Object.entries(kinds).map(([key, kind]) => [key, { state: 'ahead', kind, pages: 1, length: 1, done: 0, pagesLeft: null } as EntryFacts]));

describe('chapterNumbers (Contents, GR1)', () => {
  it('numbers the story chapters in order, leaving out the title page', () => {
    const toc = [item('Portada'), item('La casa del río'), item('El puente'), item('La montaña')];
    expect([...chapterNumbers(toc, facts({ '0': 'before' }))]).toEqual([
      ['1', 1],
      ['2', 2],
      ['3', 3],
    ]);
  });

  it('numbers the chapters listed under the book title, not the title itself', () => {
    const toc = [item('El reloj', [item('Uno'), item('Dos')])];
    expect([...chapterNumbers(toc, new Map())]).toEqual([
      ['0/0', 1],
      ['0/1', 2],
    ]);
  });

  it('adds no numbers when the chapters name their own', () => {
    const toc = [item('I. La casa'), item('II. El taller'), item('III. Una carta')];
    expect(chapterNumbers(toc, new Map()).size).toBe(0);
    expect(chapterNumbers([item('Chapter 1'), item('Chapter 2')], new Map()).size).toBe(0);
    expect(chapterNumbers([item('第一章'), item('第二章')], new Map()).size).toBe(0);
  });
});
