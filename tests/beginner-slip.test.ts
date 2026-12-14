import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACK_ON_THE_PAGE_MS, BEGINNER_BELOW, beginnerSlip, beginnerSlipDone, beginnerSlipDoneIn, isBeginnerHere, MOSTLY_NEW, watchForBeginners } from '../src/app/beginner-slip';
import { actionToast, definition, language, modal, toasts } from '../src/app/state';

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

  it('is for a reader with almost no words who knows little of the book', () => {
    expect(isBeginnerHere(0, 0.05)).toBe(true);
    expect(isBeginnerHere(BEGINNER_BELOW, 0.05)).toBe(false);
    expect(isBeginnerHere(0, MOSTLY_NEW)).toBe(false);
    expect(isBeginnerHere(0, null)).toBe(false);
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
});
