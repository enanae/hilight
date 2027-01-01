// @vitest-environment node
/**
 * The app icon and the Home Screen (stories I1 to I4, locked 4 Dec 2026): the files index.html and the
 * manifest name are there, the iPhone's launch pictures come in light and dark for every screen, and the
 * colours the phone shows while the app opens are the light scheme's page, not the old near black.
 */
import { inflateSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { SCHEME_COLOURS } from '../src/app/theme';

const fs = await vi.importActual<{ readFileSync(path: string, encoding?: 'utf8'): string | Uint8Array; existsSync(path: string): boolean }>('node:fs');
const read = (path: string) => fs.readFileSync(path, 'utf8') as string;

const INDEX = read('index.html');
const MANIFEST = JSON.parse(read('public/manifest.webmanifest')) as {
  theme_color: string;
  background_color: string;
  icons: { src: string; purpose: string }[];
};

/** The attributes of every <link rel="…"> of `rel` in index.html. */
function links(rel: string): { rel: string; href: string; media: string }[] {
  return [...INDEX.matchAll(/<link\s([^>]*)\/>/g)]
    .map(([, attributes]) => new Map([...(attributes ?? '').matchAll(/([a-z-]+)="([^"]*)"/g)].map(([, name, value]) => [name ?? '', value ?? ''])))
    .filter((attributes) => attributes.get('rel') === rel)
    .map((attributes) => ({ rel, href: attributes.get('href') ?? '', media: attributes.get('media') ?? '' }));
}

const inPublic = (href: string) => `public/${href.replace(/^\//, '')}`;

describe('the tab icon (I2)', () => {
  it('is the 16 px and 32 px drawings, with no SVG that a browser would take over them', () => {
    const icons = links('icon');
    expect(icons.map((link) => link.href)).toEqual(['/favicon.ico', '/favicon-32.png', '/favicon-16.png']);
    for (const link of icons) expect(fs.existsSync(inPublic(link.href))).toBe(true);
  });
});

describe('the app icon (I1)', () => {
  it('names files that exist, and offers Android the one-colour version to tint', () => {
    for (const icon of MANIFEST.icons) expect(fs.existsSync(`public/${icon.src}`)).toBe(true);
    expect(MANIFEST.icons.some((icon) => icon.purpose === 'monochrome')).toBe(true);
    expect(fs.existsSync('public/icon-dark.svg') && fs.existsSync('public/icon-tinted.svg')).toBe(true);
  });
});

describe('the launch pictures (I3)', () => {
  const pictures = links('apple-touch-startup-image');

  it('exist, one per screen, orientation and light or dark', () => {
    expect(pictures.length).toBeGreaterThan(0);
    for (const link of pictures) expect(fs.existsSync(inPublic(link.href))).toBe(true);
    expect(new Set(pictures.map((link) => link.media)).size).toBe(pictures.length);
  });

  it('come in pairs: every screen and orientation has a light and a dark picture', () => {
    const screens = (scheme: string) =>
      pictures
        .filter((link) => link.media.includes(`(prefers-color-scheme: ${scheme})`))
        .map((link) => link.media.replace(`(prefers-color-scheme: ${scheme})`, ''))
        .sort();
    expect(screens('dark')).toEqual(screens('light'));
    expect(screens('light').length * 2).toBe(pictures.length);
  });
});

describe('the colours while the app opens (I4)', () => {
  it("are the light scheme's desk in the manifest, as every page starts", () => {
    expect(MANIFEST.background_color).toBe(SCHEME_COLOURS.light.desk);
    expect(MANIFEST.theme_color).toBe(SCHEME_COLOURS.light.desk);
  });

  it("keep the iPhone's status bar opaque, so that iOS draws no blur over the book's name below it", () => {
    // With "default" (and "black-translucent") iOS 26 blurs the top of the page under the status bar: the running
    // head's book name came out blurred in the Home Screen app (Ane, 4 Dec; WebKit bug 301994).
    const styles = [...INDEX.matchAll(/<meta name="apple-mobile-web-app-status-bar-style" content="([^"]*)"/g)].map((m) => m[1]);
    expect(styles).toEqual(['black']);
  });
});

describe("the band clear of iOS's own blur at the top of a Home Screen app", () => {
  const STYLE = read('src/styles/base.css');
  const TOOL = read('tools/home-screen-images.mjs');

  it('starts the page below the blur in a Home Screen app on an iPhone or iPad only', () => {
    // iOS blurs the top ~30 px of the page in a Home Screen app whatever the status bar style; the book's name in
    // the running head sat in it (Ane, 4 Dec; measured on the simulator). A Safari tab and other browsers keep 0.
    expect(STYLE).toMatch(/:root\s*\{\s*--top-blur:\s*0px;/);
    expect(STYLE).toMatch(/@media \(display-mode: standalone\)\s*\{\s*@supports \(-webkit-touch-callout: none\)\s*\{\s*:root\s*\{\s*--top-blur:\s*24px;/);
    expect(STYLE).toMatch(/body\s*\{[^}]*padding-top:\s*var\(--app-top\)/);
    expect(STYLE).toMatch(/#app\s*\{[^}]*height:\s*calc\(var\(--screen-h\) - var\(--app-top\)\)/);
    expect(STYLE).toMatch(/:root\s*\{\s*--app-top:\s*var\(--top-blur\);/);
  });

  it('starts the reading screen at the very top, where a fixed strip in one colour keeps the house sharp', () => {
    // A fixed strip of 12 px stopped the blur on iOS 27.2 (28 Dec); without it the house was blurred there.
    expect(STYLE).toMatch(/:root:has\(\.reader-area\.open\)\s*\{\s*--app-top:\s*0px;/);
    expect(STYLE).toMatch(/\.bar-colour\s*\{\s*position:\s*fixed;[^}]*height:\s*12px;/);
    expect(INDEX).toContain('<div class="bar-colour bar-colour-top" aria-hidden="true"></div>');
  });

  it("draws the launch pictures as the reading screen's frame, which starts at the very top too", () => {
    expect(read('src/styles/loading.css')).toMatch(/\[data-boot='book'\] #boot-frame\s*\{\s*inset:\s*0;/);
    expect(TOOL).not.toContain('--top-blur');
  });
});

/** A PNG's pixels as RGB rows, for the 8-bit pictures headless Chrome writes (RGB or RGBA, not interlaced). */
function decodePng(bytes: Buffer): { width: number; height: number; at(x: number, y: number): string } {
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const channels = bytes[25] === 6 ? 4 : 3;
  const parts: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(bytes.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const rows: Uint8Array[] = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = new Uint8Array(stride);
    const up = rows[y - 1] ?? new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels]! : 0;
      const b = up[i]!;
      const c = i >= channels ? up[i - channels]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const add = [0, a, b, (a + b) >> 1, paeth][filter!]!;
      row[i] = (line[i]! + add) & 0xff;
    }
    rows.push(row);
  }
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return { width, height, at: (x, y) => `#${[0, 1, 2].map((k) => hex(rows[y]![x * channels + k]!)).join('')}` };
}

describe('the launch pictures are the first frame of today’s app (launch checklist F3)', () => {
  const TOKENS = read('src/styles/theme-tokens.css');
  /** A colour of the scheme, as theme-tokens.css declares it. */
  const token = (scheme: 'light' | 'dark', name: string) => {
    const block = scheme === 'light' ? TOKENS.slice(TOKENS.indexOf(":root[data-theme='light'] {")) : TOKENS.slice(TOKENS.indexOf(":root[data-theme='dark'] {"));
    return new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(block)?.[1];
  };

  it.each(['light', 'dark'] as const)('in %s: the desk tone from the top of the screen, also behind the status bar, then the page; the desk again at the bottom', (scheme) => {
    // Before, the tool drew its own copy of the frame, which kept the look of before 15 Dec (design check 17 Dec, I1).
    const picture = decodePng(fs.readFileSync(`public/launch/iphone-16-portrait-${scheme}.png`) as Buffer);
    const middle = picture.width >> 1;
    const runs: string[] = [];
    for (let y = 0; y < picture.height; y++) {
      const colour = picture.at(middle, y);
      if (runs.at(-1) !== colour) runs.push(colour);
    }
    // The second is the thin soft line between the two (--edge).
    expect([runs[0], runs[2]]).toEqual([token(scheme, 'desk'), token(scheme, 'bg')]);
    expect(runs.at(-1)).toBe(token(scheme, 'desk'));
  });
});
