// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { firstWords, nextChapterWords } from '../src/app/next-chapter-words';
import { KNOWN, UNKNOWN, type Book, type Level } from '../src/types';

const levels = (known: string[]) => (word: string): Level => (known.includes(word) ? KNOWN : UNKNOWN);

describe('the next chapter\'s first words', () => {
  it('are the words to stop at in reading order, each once, without known words', () => {
    const words = firstWords(['The cat saw the dog. The cat ran.'], 'en', levels(['saw', 'the']), 10).map((w) => w.word);
    expect(words).toEqual(['cat', 'dog', 'ran']);
  });

  it('stop at the count asked for', () => {
    expect(firstWords(['one two three four five'], 'en', levels([]), 2).map((w) => w.word)).toEqual(['one', 'two']);
  });

  it('keep how each word is printed, the text before it and whether it opens a sentence', () => {
    const [first, second] = firstWords(['Mutter kam. Dann ging sie.'], 'de', levels([]), 10);
    expect(first).toMatchObject({ printed: { text: 'Mutter', opening: true, before: '' } });
    expect(second?.printed).toMatchObject({ text: 'kam', opening: false, before: 'Mutter ' });
  });

  it('keep the vowels an Arabic word is printed with, for its lookup', () => {
    const [word] = firstWords(['أُحِبُّ القِرَاءَةَ'], 'ar', levels([]), 1);
    expect(word?.printed?.text).toBe('أُحِبُّ');
  });

  it('pass over sections without words and stop at the book\'s end', async () => {
    const sections = [['First chapter.'], [], ['  '], ['Second chapter starts here.']];
    const book = { sectionCount: sections.length, textBlocks: async (i: number) => sections[i]! } as unknown as Book;
    expect((await nextChapterWords(book, 'en', 0, levels([]))).map((w) => w.word)).toEqual(['second', 'chapter', 'starts', 'here']);
    expect(await nextChapterWords(book, 'en', 3, levels([]))).toEqual([]);
  });
});
