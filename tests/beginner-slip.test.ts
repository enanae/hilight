import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BEGINNER_BELOW, beginnerSlip, beginnerSlipDone, beginnerSlipDoneIn, isBeginnerHere, MOSTLY_NEW } from '../src/app/beginner-slip';
import { actionToast } from '../src/app/state';

describe('the slip for a reader new to a language (study D2-B)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => (actionToast.value = null));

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

  it('says it is normal, in plain words, and Got it puts it away', () => {
    const slip = beginnerSlip('es');
    expect(slip.message).toBe('Lots of underlined words? That is normal when you are new to Spanish.');
    expect(slip.detail).toMatch(/Tap only the words you want to learn/);
    actionToast.value = slip;
    slip.run();
    expect(actionToast.value).toBeNull();
  });
});
