import { beforeEach, describe, expect, it, vi } from 'vitest';

const saved = vi.hoisted(() => ({ words: [] as string[] }));
vi.mock('../src/vocab/vocabulary', async (original) => {
  const real = await original<typeof import('../src/vocab/vocabulary')>();
  return { ...real, vocabulary: new Proxy(real.vocabulary, { get: (target, key) => (key === 'saved' ? () => saved.words : Reflect.get(target, key)) }) };
});

import { followFirstChineseBook } from '../src/app/chinese-from-book';
import { CHINESE_VARIANT_KEY, chineseVariant } from '../src/app/state';
import type { Book } from '../src/types';

const book = (text: string) => ({ sectionCount: 2, textBlocks: async () => [text] }) as unknown as Book;
const SIMPLIFIED = '这个时候我们说过的话，他们还没有听见。';
const TRADITIONAL = '這個時候我們說過的話，他們還沒有聽見。';

describe('the first Chinese book sets the characters words are written in (F-042)', () => {
  beforeEach(() => {
    localStorage.clear();
    saved.words = [];
    chineseVariant.value = 'tw';
  });

  it('follows a book in Simplified characters until the reader chooses', async () => {
    await followFirstChineseBook(book(SIMPLIFIED));
    expect(chineseVariant.value).toBe('cn');
    expect(localStorage.getItem(CHINESE_VARIANT_KEY)).toBe('cn');
    // Chosen now: the next book changes nothing.
    await followFirstChineseBook(book(TRADITIONAL));
    expect(chineseVariant.value).toBe('cn');
  });

  it('keeps a choice the reader made, and changes nothing once Chinese words are saved', async () => {
    localStorage.setItem(CHINESE_VARIANT_KEY, 'tw');
    await followFirstChineseBook(book(SIMPLIFIED));
    expect(chineseVariant.value).toBe('tw');
    localStorage.clear();
    saved.words = ['我们'];
    await followFirstChineseBook(book(SIMPLIFIED));
    expect(chineseVariant.value).toBe('tw');
  });
});
