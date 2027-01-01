// @vitest-environment node
/**
 * Every sheet has the same corners and every place is dimmed the same under a sheet inside it (style guide, "Three
 * corners"). On 25 Dec 2026 nine sheets had the corners of a card, and the dimming was written out in three places.
 */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readdirSync, readFileSync } = await vi.importActual<{
  readdirSync(path: string): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

const STYLES = 'src/styles';

/** What a style sheet declares, as `selector { property: value }`, without the comments. */
function declarations(file: string): { place: string; property: string; value: string }[] {
  const css = readFileSync(`${STYLES}/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) =>
    body!
      .split(';')
      .map((line) => line.split(/:(.*)/s).map((part) => part.trim()))
      .filter(([property, value]) => property && value)
      .map(([property, value]) => ({ place: `${file}: ${selector!.trim()}`, property: property!, value: value! })),
  );
}

const all = readdirSync(STYLES)
  .filter((file) => file.endsWith('.css') && file !== 'theme-tokens.css')
  .flatMap(declarations);

/** Small drawings that are round at the top alone, and are no sheet. */
const DRAWINGS = ['settings-book.css: .after-mark-panel', 'vocab-layout.css: .vt-chapter-bar'];

describe('the looks of a sheet', () => {
  it('has the corners of --layer-radius wherever only the top is round', () => {
    const others = all
      .filter(({ property, value }) => property === 'border-radius' && / 0 0$/.test(value) && value !== 'var(--layer-radius) var(--layer-radius) 0 0')
      .map(({ place }) => place)
      .filter((place) => !DRAWINGS.includes(place));
    expect(others).toEqual([]);
  });

  it('dims the place under it with --dim or --overlay', () => {
    // Sort leaves the book in sight, so its dimming is much lighter.
    const others = all.filter(({ place, property, value }) => /^background(-color)?$/.test(property) && /^rgba?\(0[ ,]+0[ ,]+0\s*[,/]\s*0?\.\d+\)$/.test(value) && /(dim|scrim|backdrop)/.test(place)).map(({ place }) => place);
    expect(others.filter((place) => !place.startsWith('sort.css'))).toEqual([]);
  });
});
