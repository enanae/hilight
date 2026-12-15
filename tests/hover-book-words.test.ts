// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

/**
 * A word in the book takes the hover wash at once. While the page scrolls, word after word passes under a resting
 * pointer; a fade on each made Chrome draw one frame in five late (14 Dec 2026, measured on a Mac with real painting:
 * tools/scroll-probe-webkit.mjs). The browser tests cannot see hover, so the stylesheet is checked here.
 */
describe('hover on the book’s words', () => {
  const css = readFileSync('src/styles/hover.css', 'utf8');

  it('gives words no fade', () => {
    const transitioned = [...css.matchAll(/([^{};]+)\{([^{}]*transition[^{}]*)\}/g)].map((m) => m[1]!);
    expect(transitioned.filter((selector) => selector.includes('hl-word'))).toEqual([]);
  });

  it('still gives a word the wash under the pointer', () => {
    expect(css).toMatch(/\.hl-word:hover\s*\{[^}]*background-color:\s*var\(--surface-hover-strong\)/);
  });
});
