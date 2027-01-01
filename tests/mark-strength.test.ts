import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chosenStrongerMarks, marksAreStrong, startMarkStrength, STRONGER_MARKS_KEY, strongerMarks } from '../src/app/mark-strength';
import { writtenWithoutSpaces } from '../src/languages/writing';
import { language } from '../src/app/state';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

/** A matchMedia whose answer to the more-contrast query the test sets, and changes with `change`. */
function fakeDevice(moreContrast: boolean) {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  vi.stubGlobal('matchMedia', (query: string) => {
    expect(query).toBe('(prefers-contrast: more)');
    return {
      get matches() {
        return moreContrast;
      },
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
    };
  });
  return {
    change(to: boolean) {
      moreContrast = to;
      for (const listener of [...listeners]) listener({ matches: to });
    },
  };
}

const html = document.documentElement;
let stop: (() => void) | null = null;

beforeEach(() => {
  chosenStrongerMarks.value = false;
  language.value = 'es';
  delete html.dataset.marks;
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.unstubAllGlobals();
});

describe('stronger marks', () => {
  it('follow the reader\'s choice, else the device asking for more contrast or a language without spaces (R16 S2)', () => {
    expect(marksAreStrong(null, false, 'es')).toBe(false);
    expect(marksAreStrong(null, true, 'es')).toBe(true);
    expect(marksAreStrong(null, false, 'ja')).toBe(true);
    expect(marksAreStrong(true, false, 'es')).toBe(true);
    // A choice of Off holds even when the device asks: the switch shows what is drawn.
    expect(marksAreStrong(false, true, 'es')).toBe(false);
  });

  it('are off by default and follow the setting on the page', () => {
    fakeDevice(false);
    stop = startMarkStrength();
    expect(html.dataset.marks).toBeUndefined();
    chosenStrongerMarks.value = true;
    expect(html.dataset.marks).toBe('strong');
    expect(localStorage.getItem(STRONGER_MARKS_KEY)).toBe('on');
    chosenStrongerMarks.value = false;
    expect(html.dataset.marks).toBeUndefined();
  });

  it('are on for Chinese, Japanese and Thai until the reader chooses, and off for languages written with spaces (round B, U2)', () => {
    fakeDevice(false);
    chosenStrongerMarks.value = null;
    localStorage.removeItem(STRONGER_MARKS_KEY);
    stop = startMarkStrength();
    expect(html.dataset.marks).toBeUndefined();
    for (const lang of ['zh', 'zh-TW', 'ja', 'th']) {
      language.value = lang;
      expect({ lang, strong: html.dataset.marks }).toEqual({ lang, strong: 'strong' });
    }
    // The default is not written down: it follows the book.
    expect(localStorage.getItem(STRONGER_MARKS_KEY)).toBeNull();
    // The reader can still turn them off, and their choice holds for every language.
    chosenStrongerMarks.value = false;
    expect(html.dataset.marks).toBeUndefined();
    expect(localStorage.getItem(STRONGER_MARKS_KEY)).toBe('off');
    expect(strongerMarks.value).toBe(false);
  });

  it('know the languages written without spaces between words', () => {
    expect(['zh', 'zh-Hant', 'ja', 'JA', 'th'].every(writtenWithoutSpaces)).toBe(true);
    expect(['es', 'ko', 'ar', 'nb'].some(writtenWithoutSpaces)).toBe(false);
  });

  it('follow the device asking for more contrast, and stop following it when stopped', () => {
    const device = fakeDevice(true);
    chosenStrongerMarks.value = null;
    language.value = 'es';
    stop = startMarkStrength();
    expect(html.dataset.marks).toBe('strong');
    // The switch in Settings says On too.
    expect(strongerMarks.value).toBe(true);
    device.change(false);
    expect(html.dataset.marks).toBeUndefined();
    stop();
    stop = null;
    device.change(true);
    expect(html.dataset.marks).toBeUndefined();
  });

  it('are drawn from tokens only: no mark rule depends on the media query itself', () => {
    for (const file of ['src/styles/book-words.css', 'src/styles/base.css']) {
      expect(readFileSync(file, 'utf8')).not.toContain('prefers-contrast');
    }
    const tokens = readFileSync('src/styles/theme-tokens.css', 'utf8');
    expect(tokens).toMatch(/:root\[data-marks='strong'\][^{]*\{[^}]*--mark-edge-width: 1\.5px/);
  });
});
