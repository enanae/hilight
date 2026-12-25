// @vitest-environment node
/**
 * The pictures in Settings take their colours from the app: a colour written straight into the CSS or the drawings of
 * Settings stays as it is when the app changes (25 Dec 2026: the drawn strip was still an old yellow). How the pictures
 * look beside the real screen is compared in e2e/settings-pictures.e2e.mjs.
 */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readdirSync, readFileSync } = await vi.importActual<{ readdirSync(path: string): string[]; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const COLOUR = /#[0-9a-f]{3,8}\b(?=\s*[;,)'"])|\b(?:rgb|hsl|oklch|oklab|lab|lch)a?\(/gi;

const filesIn = (dir: string, wanted: RegExp) => readdirSync(dir).filter((name) => wanted.test(name)).map((name) => `${dir}/${name}`);

const writtenColours = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').match(COLOUR) ?? [];

describe('the pictures in Settings', () => {
  it('finds a written colour, and lets the shared ones through', () => {
    expect(writtenColours("a { background: #f8cf4a; color: rgb(0 0 0); } <i style={{ background: '#fff' }} />")).toEqual(['#f8cf4a', 'rgb(', '#fff']);
    expect(writtenColours('a { background: var(--learning); } /* #f8cf4a; */')).toEqual([]);
  });

  it.each([...filesIn('src/styles', /^(?:page-picture|help|settings-).*\.css$/), ...filesIn('src/app/components/settings', /\.tsx$/)])('%s has no colour of its own', (file) => {
    expect(writtenColours(readFileSync(file, 'utf8'))).toEqual([]);
  });
});
