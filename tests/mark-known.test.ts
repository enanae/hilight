import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, closeBook, markChapterKnown, reader } from '../src/app/actions';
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
    mark.mockResolvedValue({ previous: Array.from({ length: 1338 }, (_, i) => ({ word: `w${i}`, level: 0 as const })), kept: 0 });
    await markChapterKnown();
    expect(message()).toBe('Marked 1,338 words as known');
  });

  it('says how many learning words it left alone', async () => {
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }, { word: 'b', level: 0 }], kept: 2 });
    await markChapterKnown();
    expect(message()).toBe('Marked 2 words as known, 2 learning words kept');
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }], kept: 1 });
    await markChapterKnown();
    expect(message()).toBe('Marked 1 word as known, 1 learning word kept');
  });

  it('undoes only the words not changed since', async () => {
    const words = Array.from({ length: 300 }, (_, i) => `m${i}`);
    await vocabulary.set('en', [{ word: 'm0', level: 1 }]);
    mark.mockImplementation(async () => ({
      previous: await vocabulary.set('en', words.map((word) => ({ word, level: 2 }))),
      kept: 0,
    }));
    await markChapterKnown();
    expect(message()).toBe('Marked 300 words as known');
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

  it('goes away when the book is closed', async () => {
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }], kept: 0 });
    await markChapterKnown();
    expect(message()).toBeDefined();
    closeBook();
    expect(message()).toBeUndefined();
  });

  it('goes away when the language changes, and not when it stays', async () => {
    language.value = 'en';
    mark.mockResolvedValue({ previous: [{ word: 'a', level: 0 }], kept: 0 });
    await markChapterKnown();
    await changeLanguage('en');
    expect(message()).toBeDefined();
    await changeLanguage('fr');
    expect(message()).toBeUndefined();
    language.value = 'en';
  });

  it('shows nothing when no word changed', async () => {
    mark.mockResolvedValue({ previous: [], kept: 3 });
    await markChapterKnown();
    expect(toasts.value).toEqual([]);
  });
});
