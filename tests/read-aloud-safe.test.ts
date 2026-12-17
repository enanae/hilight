/**
 * "Read out words you open" runs inside the tap that opens a word (actions.ts, defineWord and openChunk), before the
 * rest of that tap's work (openedByTap: the word is left out of page-turn marking, the Fix step ends). A browser whose
 * speech throws (an older or locked-down one) must cost the reader the sound only, never the rest of the tap.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readOpenedAloud } from '../src/voice/listen';
import { readsAloud } from '../src/sound/settings';

describe('reading an opened word aloud', () => {
  afterEach(() => {
    readsAloud.value = false;
    vi.unstubAllGlobals();
    delete (window as { speechSynthesis?: unknown }).speechSynthesis;
  });

  it('never throws into the tap, even when the browser’s speech does', () => {
    readsAloud.value = true;
    vi.stubGlobal('SpeechSynthesisUtterance', class { lang = ''; voice: unknown = null; constructor(public text: string) {} });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { getVoices: () => [], cancel: () => {}, speak: () => { throw new Error('not allowed'); } },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => readOpenedAloud('casa', 'es')).not.toThrow();
    warn.mockRestore();
  });
});
