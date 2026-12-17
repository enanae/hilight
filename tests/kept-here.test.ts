import { beforeEach, describe, expect, it } from 'vitest';
import { keptHere, keptHereMessage, tellKeptHereNow, TELL_AFTER_WORDS } from '../src/app/kept-here';

describe('where the words are kept', () => {
  beforeEach(() => localStorage.clear());

  it('names the device as readers do', () => {
    expect(keptHere('iPhone')).toBe('Kept on this iPhone');
    expect(keptHere('Android tablet')).toBe('Kept on this tablet');
    expect(keptHere('Mac')).toBe('Kept on this computer');
  });

  it('tells once, after enough words with no backup', () => {
    expect(tellKeptHereNow(TELL_AFTER_WORDS - 1, undefined)).toBe(false);
    expect(tellKeptHereNow(TELL_AFTER_WORDS, Date.now())).toBe(false);
    expect(tellKeptHereNow(TELL_AFTER_WORDS, undefined)).toBe(true);
    expect(tellKeptHereNow(TELL_AFTER_WORDS + 5, undefined)).toBe(false);
  });

  it('says what a backup is for on a phone and on a computer', () => {
    expect(keptHereMessage('iPhone')).toBe('Your words are kept on this iPhone, in this browser, not online. Back up to keep them if you get a new phone.');
    expect(keptHereMessage('Mac')).toContain('if this computer is lost or the browser is cleared');
  });
});

// Promise D-003: opened from the Home Screen there is no browser in sight, so the words are said to be in the app.
describe('where the words are kept, in the Home Screen app (D-003)', () => {
  it('says the HiLight app, not this browser', () => {
    expect(keptHereMessage('iPhone', true)).toBe('Your words are kept on this iPhone, in the HiLight app, not online. Back up to keep them if you get a new phone.');
    expect(keptHereMessage('iPhone', false)).toContain('in this browser');
  });
});
