import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markChapterKnown, reader } from '../src/app/actions';
import { toasts } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/reader/reader', () => ({
  createReader: () => ({ book: { value: null }, markSectionKnown: vi.fn() }),
}));

const mark = vi.mocked(reader.markSectionKnown);

beforeEach(() => {
  toasts.value = [];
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

  it('undoes with the levels it returned', async () => {
    const previous = [{ word: 'a', level: 0 as const }];
    mark.mockResolvedValue({ previous, kept: 0 });
    const set = vi.spyOn(vocabulary, 'set').mockResolvedValue([]);
    await markChapterKnown();
    await toasts.value.find((t) => t.kind === 'undo')?.undo?.();
    expect(set).toHaveBeenCalledWith(expect.any(String), previous);
  });

  it('shows nothing when no word changed', async () => {
    mark.mockResolvedValue({ previous: [], kept: 3 });
    await markChapterKnown();
    expect(toasts.value).toEqual([]);
  });
});
