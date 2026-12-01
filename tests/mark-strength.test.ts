import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { marksAreStrong, startMarkStrength, STRONGER_MARKS_KEY, strongerMarks } from '../src/app/mark-strength';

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
  strongerMarks.value = false;
  delete html.dataset.marks;
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.unstubAllGlobals();
});

describe('stronger marks', () => {
  it('are strong when the reader chooses them or the device asks for more contrast', () => {
    expect(marksAreStrong(false, false)).toBe(false);
    expect(marksAreStrong(true, false)).toBe(true);
    expect(marksAreStrong(false, true)).toBe(true);
    expect(marksAreStrong(true, true)).toBe(true);
  });

  it('are off by default and follow the setting on the page', () => {
    fakeDevice(false);
    stop = startMarkStrength();
    expect(html.dataset.marks).toBeUndefined();
    strongerMarks.value = true;
    expect(html.dataset.marks).toBe('strong');
    expect(localStorage.getItem(STRONGER_MARKS_KEY)).toBe('on');
    strongerMarks.value = false;
    expect(html.dataset.marks).toBeUndefined();
  });

  it('follow the device asking for more contrast, and stop following it when stopped', () => {
    const device = fakeDevice(true);
    stop = startMarkStrength();
    expect(html.dataset.marks).toBe('strong');
    device.change(false);
    expect(html.dataset.marks).toBeUndefined();
    stop();
    stop = null;
    device.change(true);
    expect(html.dataset.marks).toBeUndefined();
  });

  it('are drawn from tokens only: no mark rule depends on the media query itself', () => {
    for (const file of ['src/styles/book-words.css', 'src/styles/style.css']) {
      expect(readFileSync(file, 'utf8')).not.toContain('prefers-contrast');
    }
    const tokens = readFileSync('src/styles/theme-tokens.css', 'utf8');
    expect(tokens).toMatch(/:root\[data-marks='strong'\][^{]*\{[^}]*--mark-edge-width: 1\.5px/);
  });
});
