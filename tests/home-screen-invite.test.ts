/** The Home Screen invitation (story O5): after 50 saved words in Safari on an iPhone, once more after 500, never a third time. */
import { beforeEach, describe, expect, it } from 'vitest';
import { ASK_AGAIN_AFTER, countSavedWords, FIRST_ASK_AFTER, INVITE } from '../src/app/home-screen-invite';
import { homeScreenHowOpen } from '../src/app/light-surfaces';
import { actionToast } from '../src/app/state';

const save = (count: number, place: 'ios-browser' | 'ios-home-screen' | 'elsewhere' = 'ios-browser') => countSavedWords(count, place);
/** The message with a button in the slip now (read through a call, so that TypeScript does not narrow it). */
const shown = () => actionToast.value;
/** The reader puts the slip away with ×, as Toasts.tsx does. */
const notNow = () => {
  const shown = actionToast.value!;
  actionToast.value = null;
  shown.dismissed?.();
};

beforeEach(() => {
  localStorage.clear();
  actionToast.value = null;
  homeScreenHowOpen.value = false;
});

describe('the Home Screen invitation', () => {
  it('asks in the slip once 50 words are saved, with How', () => {
    save(FIRST_ASK_AFTER - 1);
    expect(actionToast.value).toBeNull();
    save(1);
    expect(actionToast.value).toMatchObject({ message: INVITE, label: 'How' });
  });

  it('× means not now: it asks again after another 500 words, and never a third time', () => {
    save(FIRST_ASK_AFTER);
    notNow();
    save(ASK_AGAIN_AFTER - 1);
    expect(actionToast.value).toBeNull();
    save(1);
    expect(shown()?.message).toBe(INVITE);
    notNow();
    save(10_000);
    expect(actionToast.value).toBeNull();
  });

  it('How opens the sheet, and it never asks again', () => {
    save(FIRST_ASK_AFTER);
    actionToast.value!.run();
    expect(homeScreenHowOpen.value).toBe(true);
    actionToast.value = null;
    save(10_000);
    expect(actionToast.value).toBeNull();
  });

  it('waits while another message with a button shows, and asks with the next word saved', () => {
    const other = { message: 'Back up?', label: 'Back up', run: () => {} };
    actionToast.value = other;
    save(FIRST_ASK_AFTER);
    expect(actionToast.value).toBe(other);
    actionToast.value = null;
    save(1);
    expect(shown()?.message).toBe(INVITE);
  });

  it('only in Safari on an iPhone or iPad', () => {
    save(1000, 'ios-home-screen');
    save(1000, 'elsewhere');
    expect(actionToast.value).toBeNull();
  });
});
