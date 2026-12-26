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
    expect(keptHereMessage('iPhone', false, null)).toBe('Your words are kept on this iPhone, in this browser, not online. Back up to keep them if you get a new phone.');
    expect(keptHereMessage('Mac', false, null)).toContain('if this computer is lost or the browser is cleared');
  });
});

// Promise D-003: opened from the Home Screen there is no browser in sight, so the words are said to be in the app.
describe('where the words are kept, in the Home Screen app (D-003)', () => {
  it('says the HiLight app, not this browser', () => {
    expect(keptHereMessage('iPhone', true, null)).toBe('Your words are kept on this iPhone, in the HiLight app, not online. Back up to keep them if you get a new phone.');
    expect(keptHereMessage('iPhone', false, null)).toContain('in this browser');
  });
});

// Walk of 21 Dec 2026: Safari deleted a reader's words after nine days away, and the first session never said it could.
describe('where the words are kept, in a browser that deletes them after seven days', () => {
  const iPhoneSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  it('names the seven days in the first message', () => {
    const clues = { userAgent: iPhoneSafari, place: 'ios-browser' as const, device: 'iPhone' as const, standalone: false, kept: undefined };
    expect(keptHereMessage('iPhone', false, clues)).toBe('Your words are saved only in Safari on this iPhone. Make a backup before you stay away from HiLight for more than a week. In Safari, data from a website is deleted after seven days without a visit. With a backup, you can get your words back.');
  });
  it('says nothing of seven days in the Home Screen app', () => {
    const clues = { userAgent: iPhoneSafari, place: 'ios-home-screen' as const, device: 'iPhone' as const, standalone: true, kept: undefined };
    expect(keptHereMessage('iPhone', true, clues)).not.toContain('seven days');
  });
});
