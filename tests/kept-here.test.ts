import { beforeEach, describe, expect, it } from 'vitest';
import { keptHere, keptHereLine, keptHereMessage, tellKeptHereNow, TELL_AFTER_WORDS, deviceIcon } from '../src/app/kept-here';

const DAY = 86_400_000;

describe('where the words are kept', () => {
  beforeEach(() => localStorage.clear());

  it('names the device as readers do', () => {
    expect(keptHere('iPhone')).toBe('Kept on this iPhone');
    expect(keptHere('Android tablet')).toBe('Kept on this tablet');
    expect(keptHere('Mac')).toBe('Kept on this computer');
    expect(deviceIcon('iPad')).toBe('device-phone');
    expect(deviceIcon('Windows computer')).toBe('device-computer');
  });

  it('says when the last backup was and how much changed since', () => {
    const now = Date.UTC(2026, 11, 9, 12);
    expect(keptHereLine(now, 'iPhone', undefined, 5)).toBe('Kept only on this iPhone. No backup yet.');
    expect(keptHereLine(now, 'iPhone', now - 3 * DAY, 38)).toBe('Kept on this iPhone. Last backup 3 days ago, 38 words changed since.');
    expect(keptHereLine(now, 'Mac', now, 0)).toBe('Kept on this computer. Last backup today, no words changed since.');
    expect(keptHereLine(now, 'Mac', now, 1)).toBe('Kept on this computer. Last backup today, 1 word changed since.');
  });

  it('tells once, after enough words with no backup', () => {
    expect(tellKeptHereNow(TELL_AFTER_WORDS - 1, undefined)).toBe(false);
    expect(tellKeptHereNow(TELL_AFTER_WORDS, Date.now())).toBe(false);
    expect(tellKeptHereNow(TELL_AFTER_WORDS, undefined)).toBe(true);
    expect(tellKeptHereNow(TELL_AFTER_WORDS + 5, undefined)).toBe(false);
  });

  it('says what a backup is for on a phone and on a computer', () => {
    expect(keptHereMessage('iPhone')).toBe('Your words are kept on this iPhone, in this browser, not online. Back up to keep them if you change phones.');
    expect(keptHereMessage('Mac')).toContain('if this computer is lost or the browser is cleared');
  });
});
