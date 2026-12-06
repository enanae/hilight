import { describe, expect, it, vi } from 'vitest';
import { contrastRatio } from '../src/levels/marks';

/**
 * The contrast promised at the top of theme-tokens.css, checked in each colour
 * scheme: text 4.5:1 (WCAG AA) on every fill it is set on, the edges of
 * controls and the focus ring 3:1 (non-text contrast) on the panels and the page.
 * A reader's own accent (launch plan B9) will be checked against the same pairs.
 */
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const css = readFileSync('src/styles/theme-tokens.css', 'utf8');
const SCHEMES = ['light', 'dark', 'sepia'] as const;

function tokensOf(scheme: (typeof SCHEMES)[number]): (name: string) => string {
  const block = new RegExp(`:root\\[data-theme='${scheme}'\\] \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  return (name) => {
    const value = new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1];
    if (value === undefined) throw new Error(`${name} is not set in the ${scheme} scheme`);
    return value;
  };
}

function expectContrast(scheme: string, token: (name: string) => string, fg: string, bg: string, minimum: number): void {
  const ratio = contrastRatio(token(fg), token(bg));
  expect({ scheme, fg, bg, enough: ratio !== null && ratio >= minimum }).toEqual({ scheme, fg, bg, enough: true });
}

describe('the colour tokens', () => {
  for (const scheme of SCHEMES) {
    const token = tokensOf(scheme);

    it(`keep text readable on every fill in ${scheme}`, () => {
      for (const bg of ['--bg', '--surface', '--surface-raised', '--control', '--selected']) expectContrast(scheme, token, '--text', bg, 4.5);
      for (const bg of ['--bg', '--surface', '--surface-raised', '--control']) {
        for (const fg of ['--text-muted', '--accent', '--danger']) expectContrast(scheme, token, fg, bg, 4.5);
      }
    });

    it(`keep the main button's text readable, and the button itself plain to see, in ${scheme}`, () => {
      expectContrast(scheme, token, '--on-primary', '--primary-fill', 4.5);
      for (const bg of ['--bg', '--surface', '--control']) expectContrast(scheme, token, '--primary-fill', bg, 4.5);
    });

    it(`draw the main button as ink by day and light paper at night in ${scheme} (round B)`, () => {
      const night = { fill: '#fbfaf7', text: '#1f1d1a' };
      const day = { fill: token('--text'), text: token('--bg') };
      expect({ fill: token('--primary-fill'), text: token('--on-primary') }).toEqual(scheme === 'dark' ? night : day);
    });

    it(`keep control edges and the focus ring visible in ${scheme}`, () => {
      for (const bg of ['--bg', '--surface']) {
        expectContrast(scheme, token, '--border-control', bg, 3);
        expectContrast(scheme, token, '--accent', bg, 3);
      }
    });

    it(`set panels apart from the page in ${scheme}`, () => {
      expect(token('--surface')).not.toBe(token('--bg'));
      expect(token('--selected')).not.toBe(token('--surface'));
    });
  }
});
