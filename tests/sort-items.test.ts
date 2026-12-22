import { beforeAll, describe, expect, it } from 'vitest';
import { itemsFor } from '../src/app/sort';
import { stretchCounts } from '../src/pile/pile';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const bookOf = (...sections: string[][]) =>
  ({ title: 'Libro', author: 'Autora', toc: [], sectionCount: sections.length, textBlocks: async (index: number) => sections[index]! }) as unknown as Book;
const candidate = (word: string) => ({ word, met: 0, ahead: 0, looked: 0 });

beforeAll(() => vocabulary.set('zh', [{ word: '书', level: 2 }]));

describe('the words of a sort with where the book has them', () => {
  it('takes every form that shows the word’s level, in reading order, each word with its own sentences', async () => {
    const book = bookOf(['他看書。', '我有书。'], ['書很好。', '他有猫。']);
    const [bookWord, cat, dog] = await itemsFor(book, 'zh', ['书', '猫', '狗'].map(candidate));
    expect(bookWord!.sentence).toBe('他看書。');
    expect(bookWord!.samples!.map(({ sentence }) => sentence)).toEqual(['他看書。', '我有书。', '書很好。']);
    expect(bookWord!.met + bookWord!.ahead).toBe(3);
    expect(cat).toMatchObject({ sentence: '他有猫。', ahead: 1, stretches: stretchCounts([12 / 16]) });
    expect(dog).toMatchObject({ sentence: null, stretches: stretchCounts([]) });
  });
});
