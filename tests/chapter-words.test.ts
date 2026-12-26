import { describe, expect, it } from 'vitest';
import { chapterCore } from '../src/app/editions';
import { chapterNumbers } from '../src/app/components/TocPanel';
import { isChapterHeading } from '../src/import/plain-text';

/** "Chapter 3" in each language HiLight reads, as its books print it. */
const HEADINGS: Record<string, string> = {
  ar: 'الفصل 3', da: 'Kapitel 3', de: 'Kapitel 3', en: 'Chapter 3', es: 'Capítulo 3', fi: 'Luku 3', fr: 'Chapitre 3', hi: 'अध्याय 3',
  id: 'Bab 3', it: 'Capitolo 3', ja: '第三章', ko: '제3장', nb: 'Kapittel 3', nl: 'Hoofdstuk 3', pl: 'Rozdział 3', pt: 'Capítulo 3',
  ru: 'Глава 3', sv: 'Kapitel 3', th: 'บทที่ 3', tr: 'Bölüm 3', uk: 'Розділ 3', vi: 'Chương 3', zh: '第三章',
};

describe('the words for "chapter"', () => {
  it.each(Object.entries(HEADINGS))('a text file in %s has its chapters at "%s"', (_language, heading) => {
    expect(isChapterHeading(heading)).toBe(true);
  });

  it('a word for "part" is a heading only with a number', () => {
    expect(isChapterHeading('Частина 2')).toBe(true);
    expect(isChapterHeading('Bagian 2')).toBe(true);
    expect(isChapterHeading('Частина людей пішла додому.')).toBe(false);
    expect(isChapterHeading('Phần lớn mọi người đã về.')).toBe(false);
  });

  it("a chapter's name is compared without its number", () => {
    expect(chapterCore('Розділ 7. Дорога в гори')).toBe('дорога в гори');
    expect(chapterCore('Rozdział VII: Droga w góry')).toBe('droga w gory');
    expect(chapterCore('Bab 7 Jalan ke gunung')).toBe('jalan ke gunung');
    expect(chapterCore('Buchstaben im Schnee')).toBe('buchstaben im schnee');
  });

  it('the list of chapters adds no number to names that have one', () => {
    const toc = ['Розділ 1', 'Розділ 2'].map((label, i) => ({ label, location: { sectionIndex: i, textOffset: 0 }, children: [] }));
    expect(chapterNumbers(toc as never, ['0', '1']).size).toBe(0);
  });
});
