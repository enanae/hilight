import { expect, it, vi } from 'vitest';

const remade = vi.hoisted(() => ({ count: 0 }));
vi.mock('../src/text/analysers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/text/analysers')>()),
  isAnalyserLoaded: (language: string) => language === 'zh',
  remakeWords: () => void remade.count++,
}));

it('splits a Chinese text again when the reader picks Zhuyin, once, and not again for other splits', async () => {
  await import('../src/app/analysers');
  const { chineseReadingStyle, wordSplitting } = await import('../src/app/state');
  const before = { remade: remade.count, splits: wordSplitting.value.count };

  chineseReadingStyle.value = 'zhuyin';
  expect(remade.count).toBe(before.remade + 1);
  expect(wordSplitting.value).toEqual({ count: before.splits + 1, language: 'zh' });

  // A correction in the book (Ignore, One word) splits only its own texts.
  wordSplitting.value = { count: before.splits + 2, language: 'zh', texts: ['丁吉'] };
  expect(remade.count).toBe(before.remade + 1);
});
