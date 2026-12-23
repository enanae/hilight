import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACK_ON_THE_PAGE_MS, BEGINNER_BELOW, beginnerSlip, beginnerSlipDone, beginnerSlipDoneIn, isMostlyNew, MOSTLY_NEW, watchForBeginners } from '../src/app/beginner-slip';
import { actionToast, definition, language, levels, modal, toasts } from '../src/app/state';
import { savesAtLeast } from '../src/vocab/word-count';
import { vocabulary } from '../src/vocab/vocabulary';

// A book the reader knows none of, so that a reader with no saved words is a beginner on it.
vi.mock('../src/app/book-words', () => ({ openBookWords: () => ['casa'] }));
vi.mock('../src/vocab/coverage', () => ({ bookCoverage: () => null, knownShare: () => 0 }));

describe('the slip for a reader new to a language (study D2-B)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    actionToast.value = null;
    vi.useRealTimers();
  });

  it('is for a reader who knows little of the book', () => {
    expect(isMostlyNew(0.05)).toBe(true);
    expect(isMostlyNew(MOSTLY_NEW)).toBe(false);
    expect(isMostlyNew(null)).toBe(false);
  });

  it('is remembered per language, so it comes once', () => {
    beginnerSlipDone('es');
    beginnerSlipDone('es');
    expect(beginnerSlipDoneIn()).toEqual(['es']);
  });

  it('says it is normal, in plain words, with no button of its own (a notice with × only)', () => {
    const slip = beginnerSlip('es');
    expect(slip.message).toBe('Lots of underlined words? That is normal when you are new to Spanish.');
    expect(slip.detail).toMatch(/Tap only the words you want to learn/);
    expect(slip).not.toHaveProperty('label');
  });

  it('waits until the reader is back on the page: not over a place opened from it, such as Practice', () => {
    language.value = 'es';
    const stop = watchForBeginners();
    for (const word of ['casa', 'ventana', 'jardín']) definition.value = { word } as typeof definition.value;
    modal.value = 'practice';
    definition.value = null;
    const slipShown = () => toasts.value.some((toast) => toast.message === beginnerSlip('es').message);
    expect(slipShown()).toBe(false);
    modal.value = null;
    vi.advanceTimersByTime(BACK_ON_THE_PAGE_MS);
    expect(slipShown()).toBe(true);
    stop();
    toasts.value = [];
  });

  it('does not come over a place opened just after the definition closed (its button press closes the definition first)', () => {
    language.value = 'es';
    const stop = watchForBeginners();
    for (const word of ['casa', 'ventana', 'jardín']) definition.value = { word } as typeof definition.value;
    definition.value = null;
    vi.advanceTimersByTime(BACK_ON_THE_PAGE_MS / 3);
    modal.value = 'practice';
    vi.advanceTimersByTime(BACK_ON_THE_PAGE_MS);
    const slipShown = () => toasts.value.some((toast) => toast.message === beginnerSlip('es').message);
    expect(slipShown()).toBe(false);
    modal.value = null;
    vi.advanceTimersByTime(BACK_ON_THE_PAGE_MS);
    expect(slipShown()).toBe(true);
    stop();
    toasts.value = [];
    modal.value = null;
  });

  it('does not come for a reader with ten saved words, and looks at no more of them than that (23 Dec 2026)', async () => {
    vi.useRealTimers();
    await vocabulary.load('es');
    await vocabulary.set('es', Array.from({ length: 200 }, (_, i) => ({ word: `palabra${i}`, level: 1 })));
    const lookedAt = vi.spyOn(vocabulary, 'levelWord');
    expect(savesAtLeast('es', BEGINNER_BELOW, levels.peek())).toBe(true);
    expect(lookedAt).toHaveBeenCalledTimes(BEGINNER_BELOW);
    expect(savesAtLeast('es', 201, levels.peek())).toBe(false);
  });
});
