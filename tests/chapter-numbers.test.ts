import { describe, expect, it } from 'vitest';
import { chapterNumbers } from '../src/app/components/TocPanel';
import type { TocItem } from '../src/types';

const item = (label: string, children: TocItem[] = []): TocItem => ({ label, href: '', location: { sectionIndex: 0, fragment: null }, children }) as unknown as TocItem;

describe('chapterNumbers (Contents, GR1): the chapters bookChapters finds, the bottom bar’s and Vocabulary’s numbering too', () => {
  it('numbers the story chapters in order, leaving out the title page', () => {
    const toc = [item('Portada'), item('La casa del río'), item('El puente'), item('La montaña')];
    expect([...chapterNumbers(toc, ['1', '2', '3'])]).toEqual([
      ['1', 1],
      ['2', 2],
      ['3', 3],
    ]);
  });

  it('numbers only the chapters, not the parts of a chapter in its file', () => {
    const toc = [item('El reloj', [item('Uno', [item('1.1'), item('1.2')]), item('Dos')])];
    expect([...chapterNumbers(toc, ['0/0', '0/1'])]).toEqual([
      ['0/0', 1],
      ['0/1', 2],
    ]);
  });

  it('adds no numbers when the chapters name their own, or before the book is measured', () => {
    const toc = [item('I. La casa'), item('II. El taller'), item('III. Una carta')];
    expect(chapterNumbers(toc, ['0', '1', '2']).size).toBe(0);
    expect(chapterNumbers([item('Chapter 1'), item('Chapter 2')], ['0', '1']).size).toBe(0);
    expect(chapterNumbers([item('第一章'), item('第二章')], ['0', '1']).size).toBe(0);
    expect(chapterNumbers([item('Uno'), item('Dos')], []).size).toBe(0);
  });
});
