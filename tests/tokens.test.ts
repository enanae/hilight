// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { contrastRatio, parseColour } from '../src/levels/marks';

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


/** `fg` laid over `bg` at `alpha`, as a hex colour (a soft fill, or a dimmed label). */
function blend(fg: string, alpha: number, bg: string): string {
  const [f, b] = [parseColour(fg)!, parseColour(bg)!];
  return `#${f.map((c, i) => Math.round(c * alpha + b[i]! * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
}

/** The alpha of an rgba() token. */
function alphaOf(value: string): number {
  return Number(/,\s*([\d.]+)\)$/.exec(value)?.[1] ?? 1);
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

    it(`draw the main button as ink by day and muted paper at night in ${scheme} (round B, open points P7)`, () => {
      const night = { fill: '#cfc8b8', text: '#1f1d1a' };
      const day = { fill: token('--text'), text: token('--bg') };
      expect({ fill: token('--primary-fill'), text: token('--on-primary') }).toEqual(scheme === 'dark' ? night : day);
    });

    it(`keep delete text 4.5:1 on a soft-fill button over every surface in ${scheme} (open points P2)`, () => {
      const fill = token('--fill');
      for (const bg of ['--bg', '--surface', '--desk', '--paper']) {
        const ratio = contrastRatio(token('--danger'), blend(fill, alphaOf(fill), token(bg)))!;
        expect({ scheme, bg, enough: ratio >= 4.5 }).toEqual({ scheme, bg, enough: true });
      }
    });

    it(`dim a greyed-out label to about 3:1, no further, in ${scheme} (open points P1)`, () => {
      const opacity = Number(token('--greyed-opacity'));
      for (const bg of ['--bg', '--surface', '--paper']) {
        const ratio = contrastRatio(blend(token('--text'), opacity, token(bg)), token(bg))!;
        expect({ scheme, bg, about3: ratio >= 2.9 && ratio < 3.6 }).toEqual({ scheme, bg, about3: true });
      }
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

describe('warm, not grey (shared parts SP6)', () => {
  for (const scheme of SCHEMES) {
    const token = tokensOf(scheme);
    it(`keeps the second ink readable on the desk, the paper and the fills in ${scheme}`, () => {
      for (const bg of ['--desk', '--paper', '--surface', '--bg']) {
        expectContrast(scheme, token, '--ink2', bg, 7);
        expectContrast(scheme, token, '--text-muted', bg, 4.5);
      }
      for (const fill of ['--fill', '--fill-strong']) {
        const under = blend(token(fill).replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)'), alphaOf(token(fill)), token('--desk'));
        const ratio = contrastRatio(token('--ink2'), under);
        expect({ scheme, fill, enough: ratio !== null && ratio >= 4.5 }).toEqual({ scheme, fill, enough: true });
      }
    });
  }

  it('keeps light mode light: its desk is plainly lighter than sepia’s', () => {
    const light = parseColour(tokensOf('light')('--desk'))!;
    const sepia = parseColour(tokensOf('sepia')('--desk'))!;
    expect(light.reduce((a, b) => a + b, 0)).toBeGreaterThan(sepia.reduce((a, b) => a + b, 0) + 30);
  });
});
