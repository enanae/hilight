import { describe, expect, it } from 'vitest';
import { bookSplitting, wordSplitting } from '../src/app/state';

describe('bookSplitting', () => {
  it('follows a new word splitting, unless none of its texts is a block of the book', () => {
    const before = bookSplitting.value;
    wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'zh' };
    expect(bookSplitting.value).toBe(before + 1);
    wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'zh', texts: ['顺序'], outsideBook: true };
    expect(bookSplitting.value).toBe(before + 1);
    wordSplitting.value = { count: wordSplitting.value.count + 1, language: 'zh', texts: ['他们走到河边。'] };
    expect(bookSplitting.value).toBe(before + 2);
  });
});
