import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage } from '../src/app/book-language';
import { closeBook } from '../src/app/open-book';
import { MARKING_KNOWN_NOTICE, markChapterKnown } from '../src/app/mark-chapter';
import { reader } from '../src/app/book-reader';
import '../src/app/actions';
import { language, toasts } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/reader/reader', () => ({
  createReader: () => ({ book: { value: null }, markSectionKnown: vi.fn(), close: vi.fn(), setLanguage: vi.fn() }),
}));

const mark = vi.mocked(reader.markSectionKnown);

beforeEach(() => {
  toasts.value = [];
  language.value = 'en';
  mark.mockReset();
});

function message(): string | undefined {
  return toasts.value.find((t) => t.kind === 'undo')?.message;
}

describe('markChapterKnown', () => {
  it('says how many words it marked', async () => {
    mark.mockResolvedValue({ previous: Array.from({ length: 1338 }, (_, i) => ({ word: `w${i}`, level: 0 as const })), kept: 0, count: 1338 });
    await markChapterKnown();
    // The first word and the count, and the list of them a press away (R21 design A).
    expect(message()).toBe('w0 and 1,337 more: Known');
    const changed = toasts.value.find((t) => t.kind === 'undo')?.changed;
    expect(changed?.words).toHaveLength(1338);
    expect(changed?.words[0]).toEqual({ word: 'w0', from: 0, to: 2 });
  });

  it('leaves the learning words it kept out of the message: the page shows them in their mark (GR6)', async () => {
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }, { word: 'b', level: 0 }], kept: 2, count: 2 });
    await markChapterKnown();
    expect(message()).toBe('a and 1 more: Known');
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }], kept: 1, count: 1 });
    await markChapterKnown();
    expect(message()).toBe('a: Known');
  });

  it('undoes only the words not changed since', async () => {
    const words = Array.from({ length: 300 }, (_, i) => `m${i}`);
    await vocabulary.set('en', [{ word: 'm0', level: 1 }]);
    mark.mockImplementation(async () => ({
      previous: await vocabulary.set('en', words.map((word) => ({ word, level: 2 }))),
      kept: 0,
      count: words.length,
    }));
    await markChapterKnown();
    expect(message()).toBe('m0 and 299 more: Known');
    // Three words tapped since: to learning, to unknown, and round to known again.
    await vocabulary.set('en', [{ word: 'm1', level: 1 }]);
    await vocabulary.set('en', [{ word: 'm2', level: 0 }]);
    await vocabulary.set('en', [{ word: 'm3', level: 0 }]);
    await vocabulary.set('en', [{ word: 'm3', level: 1 }]);
    await vocabulary.set('en', [{ word: 'm3', level: 2 }]);
    await toasts.value.find((t) => t.kind === 'undo')?.undo?.();
    expect([1, 2, 3].map((i) => vocabulary.level('en', `m${i}`))).toEqual([1, 0, 2]);
    expect(vocabulary.level('en', 'm0')).toBe(1);
    expect(words.slice(4).every((word) => vocabulary.level('en', word) === 0)).toBe(true);
  });

  it('lists the words, not the forms whose level is their dictionary form\'s ("Mark 27", R18)', async () => {
    mark.mockResolvedValue({ previous: Array.from({ length: 28 }, (_, i) => ({ word: `f${i}`, level: 0 as const })), kept: 0, count: 27 });
    const levelWord = vi.spyOn(vocabulary, 'levelWord').mockImplementation((_, word) => (word === 'f27' ? 'f0' : word));
    try {
      await markChapterKnown();
    } finally {
      levelWord.mockRestore();
    }
    expect(message()).toBe('f0 and 26 more: Known');
  });

  it('goes away when the book is closed', async () => {
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }], kept: 0, count: 1 });
    await markChapterKnown();
    expect(message()).toBeDefined();
    closeBook();
    expect(message()).toBeUndefined();
  });

  it('goes away when the language changes, and not when it stays', async () => {
    language.value = 'en';
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }], kept: 0, count: 1 });
    await markChapterKnown();
    await changeLanguage('en');
    expect(message()).toBeDefined();
    await changeLanguage('fr');
    expect(message()).toBeUndefined();
    language.value = 'en';
  });

  it('ignores a second press while the first is working, and takes a press after it ends', async () => {
    let finish!: (value: { previous: { word: string; level: 0 }[]; kept: number; count: number }) => void;
    mark.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const first = markChapterKnown();
    const second = markChapterKnown();
    expect(second).toBe(first);
    expect(mark).toHaveBeenCalledTimes(1);
    finish({ previous: [{ word: 'a', level: 0 }], kept: 0, count: 1 });
    await first;
    mark.mockResolvedValue({ previous: [], kept: 0, count: 0 });
    await markChapterKnown();
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('says it is working when the work takes a while, and takes the message away when it ends', async () => {
    vi.useFakeTimers();
    try {
      let finish!: (value: { previous: { word: string; level: 0 }[]; kept: number; count: number }) => void;
      mark.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      const run = markChapterKnown();
      expect(toasts.value).toEqual([]);
      vi.advanceTimersByTime(100);
      expect(toasts.value.map((t) => t.message)).toEqual([MARKING_KNOWN_NOTICE]);
      finish({ previous: [{ word: 'a', level: 0 }], kept: 0, count: 1 });
      await run;
      expect(toasts.value.map((t) => t.message)).toEqual(['a: Known']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows nothing when no word changed', async () => {
    mark.mockResolvedValue({ previous: [], kept: 3, count: 0 });
    await markChapterKnown();
    expect(toasts.value).toEqual([]);
  });
});
