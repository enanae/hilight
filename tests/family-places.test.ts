/** Which words of a family have been read, come later in the book, or are not in it, and their order on the Family page. */
import { describe, expect, it } from 'vitest';
import { firstPlaces, familyGroups, whereRead, withBookWords } from '../src/families/family-places';
import { BookRead } from '../src/vocab/book-read';

function bookOf(sections: string[][]): BookRead {
  const read = new BookRead('es');
  for (const blocks of sections) {
    const section = read.startSection();
    blocks.forEach((block) => section.add(block));
    section.end();
  }
  return read;
}

const itself = (word: string) => [word];
const upToMiddleOfSecond = (section: number, share: number) => section < 1 || (section === 1 && share <= 0.5);

describe("a family word's first place in the book", () => {
  const book = bookOf([['Quiere componer una canción.'], ['Hay que imponer orden.', 'Van a proponer una idea nueva.'], ['Otra vez componer. Suponer es fácil.']]);

  it('is read only up to the end of the page on screen', () => {
    const places = firstPlaces(book, ['componer', 'imponer', 'proponer', 'suponer', 'oponer'], itself, upToMiddleOfSecond);
    expect([...places].map(([word, place]) => [word, place.section, place.isRead])).toEqual([
      ['componer', 0, true],
      ['imponer', 1, true],
      ['proponer', 1, false],
      ['suponer', 2, false],
    ]);
  });

  it('is on a page read, where a later chapter was read before an earlier one', () => {
    const places = firstPlaces(book, ['componer'], itself, (section) => section === 2);
    expect(places.get('componer')).toMatchObject({ section: 2, isRead: true });
  });

  it('is found by any form of the word, and one form can stand for two words', () => {
    const forms = (word: string) => (word === 'hacer' ? ['hacer', 'hecho'] : [word]);
    const places = firstPlaces(bookOf([['Es un hecho.']]), ['hacer', 'hecho'], forms, () => true);
    expect([...places.keys()].sort()).toEqual(['hacer', 'hecho']);
  });
});

describe('the words of a family', () => {
  const none = { format: 1 as const, words: { 东区: { g: 'eastern district' } } };
  const family = (kind: 'characters' | 'roots', key: string, centre: string) => ({ kind, key, shared: key, about: {}, centre: { word: centre }, relatives: [{ word: '山区' }] });

  it('are also the words of the book with the character, where the family is one of a character', () => {
    const words = ['山区', '东区', '西区', '区', '城市', '老城区'];
    const found = withBookWords(family('characters', '区', '西区'), { ...none, kind: 'characters', language: 'zh', characters: {}, meanings: {} }, words);
    expect(found.relatives).toEqual([{ word: '山区' }, { word: '东区', g: 'eastern district' }, { word: '老城区' }]);
  });

  it('are only those the file has, in a language where the same letters can be another word', () => {
    const roots = family('roots', 'hac', 'hacer');
    expect(withBookWords(roots, { ...none, kind: 'roots', families: {}, roots: {}, stems: {}, affixes: {} }, ['hacha'])).toBe(roots);
  });

  it('count as read when they have a level, wherever they are', () => {
    const later = { section: 3, share: 0, isRead: false };
    expect(whereRead(undefined, true)).toBe('read');
    expect(whereRead(later, true)).toBe('read');
    expect(whereRead(later, false)).toBe('later');
    expect(whereRead(undefined, false)).toBe('elsewhere');
  });

  it('are those read, those later in the book and the others, most common first; in each, those that end with the shared part first', () => {
    const at = (section: number, isRead: boolean) => ({ section, share: 0, isRead });
    const places = new Map([['山区', at(2, true)], ['区别', at(0, true)], ['市区', at(1, true)], ['灾区', at(9, false)]]);
    const relatives = ['区域', '地区', '区别', '灾区', '山区', '市区', '社区'].map((word) => ({ word }));
    const groups = familyGroups({ relatives, shared: '区', key: '区' }, (word) => places.get(word), (word) => word === '社区');
    const wordsOf = (group: { word: string }[]) => group.map((r) => r.word);
    expect(wordsOf(groups.read)).toEqual(['市区', '山区', '社区', '区别']);
    expect(wordsOf(groups.later)).toEqual(['灾区']);
    expect(wordsOf(groups.elsewhere)).toEqual(['地区', '区域']);
  });
});
