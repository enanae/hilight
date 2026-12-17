/** Promise C-027: the book end's count takes words at every middle level, so its line names every one of them. */
import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';

const { wordsAtMiddleLevels } = await import('../src/app/chapter-end');

describe('book end: words to practise (C-027)', () => {
  it('names the one middle level when there is one', () => {
    expect(wordsAtMiddleLevels(12, ['Learning'])).toBe('12 words from this book are Learning.');
    expect(wordsAtMiddleLevels(1, ['Learning'])).toBe('1 word from this book is Learning.');
  });

  it('names every middle level when there are more', () => {
    expect(wordsAtMiddleLevels(12, ['Learning', 'Familiar'])).toBe('12 words from this book are Learning or Familiar.');
    expect(wordsAtMiddleLevels(3, ['New', 'Seen', 'Familiar'])).toBe('3 words from this book are New, Seen or Familiar.');
  });
});
