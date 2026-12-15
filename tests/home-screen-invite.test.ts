/** The Home Screen invitation (story O5): after 50 saved words in Safari on an iPhone, once more after 500, never a third time. */
import { beforeEach, describe, expect, it } from 'vitest';
import { ASK_AGAIN_AFTER, countSavedWords, FIRST_ASK_AFTER, INVITE } from '../src/app/home-screen-invite';
import { homeScreenHowOpen } from '../src/app/light-surfaces';
import { answer, putAway, waitingRequests } from '../src/app/requests';

const save = (count: number, place: 'ios-browser' | 'ios-home-screen' | 'elsewhere' = 'ios-browser') => countSavedWords(count, place);
/** The invitation waiting for the next chapter end (story MA6), or null. */
const shown = () => waitingRequests.value.find((request) => request.id === 'home-screen') ?? null;
/** The reader presses Not now at the chapter end. */
const notNow = () => putAway(shown()!);

beforeEach(() => {
  localStorage.clear();
  waitingRequests.value = [];
  homeScreenHowOpen.value = false;
});

describe('the Home Screen invitation', () => {
  it('asks at the next chapter end once 50 words are saved, with How', () => {
    save(FIRST_ASK_AFTER - 1);
    expect(shown()).toBeNull();
    save(1);
    expect(shown()).toMatchObject({ message: INVITE, label: 'Show me how' });
  });

  it('Not now: it asks again after another 500 words, and never a third time', () => {
    save(FIRST_ASK_AFTER);
    notNow();
    save(ASK_AGAIN_AFTER - 1);
    expect(shown()).toBeNull();
    save(1);
    expect(shown()?.message).toBe(INVITE);
    notNow();
    save(10_000);
    expect(shown()).toBeNull();
  });

  it('How opens the sheet, and it never asks again', () => {
    save(FIRST_ASK_AFTER);
    answer(shown()!);
    expect(homeScreenHowOpen.value).toBe(true);
    save(10_000);
    expect(shown()).toBeNull();
  });

  it('waits behind a request about words at risk, and is waiting once (MA6)', () => {
    waitingRequests.value = [{ id: 'backup', message: 'Back up?', label: 'Back up', run: () => {}, atRisk: true }];
    save(FIRST_ASK_AFTER);
    save(1);
    expect(waitingRequests.value.map((r) => r.id)).toEqual(['backup', 'home-screen']);
  });

  it('only in Safari on an iPhone or iPad', () => {
    save(1000, 'ios-home-screen');
    save(1000, 'elsewhere');
    expect(shown()).toBeNull();
  });
});
