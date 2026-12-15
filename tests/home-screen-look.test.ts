// @vitest-environment node
/**
 * The app icon and the Home Screen (stories I1 to I4, locked 4 Dec 2026): the files index.html and the
 * manifest name are there, the iPhone's launch pictures come in light and dark for every screen, and the
 * colours the phone shows while the app opens are the light scheme's page, not the old near black.
 */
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
  it("are the light scheme's page in the manifest", () => {
    expect(MANIFEST.background_color).toBe(SCHEME_COLOURS.light.bg);
    expect(MANIFEST.theme_color).toBe(SCHEME_COLOURS.light.bg);
  });

  it("keep the iPhone's status bar opaque, so that iOS draws no blur over the book's name below it", () => {
    // With "default" (and "black-translucent") iOS 26 blurs the top of the page under the status bar: the running
    // head's book name came out blurred in the Home Screen app (Ane, 4 Dec; WebKit bug 301994).
    const styles = [...INDEX.matchAll(/<meta name="apple-mobile-web-app-status-bar-style" content="([^"]*)"/g)].map((m) => m[1]);
    expect(styles).toEqual(['black']);
  });
});

describe("the band clear of iOS's own blur at the top of a Home Screen app", () => {
  const STYLE = read('src/styles/style.css');
  const TOOL = read('tools/home-screen-images.mjs');

  it('starts the page below the blur in a Home Screen app on an iPhone or iPad only', () => {
    // iOS blurs the top ~30 px of the page in a Home Screen app whatever the status bar style; the book's name in
    // the running head sat in it (Ane, 4 Dec; measured on the simulator). A Safari tab and other browsers keep 0.
    expect(STYLE).toMatch(/:root\s*\{\s*--top-blur:\s*0px;/);
    expect(STYLE).toMatch(/@media \(display-mode: standalone\)\s*\{\s*@supports \(-webkit-touch-callout: none\)\s*\{\s*:root\s*\{\s*--top-blur:\s*24px;/);
    expect(STYLE).toMatch(/body\s*\{[^}]*padding-top:\s*var\(--top-blur\)/);
    expect(STYLE).toMatch(/#app\s*\{[^}]*height:\s*calc\(100dvh - var\(--top-blur\)\)/);
  });

  it('draws the launch pictures with the same band, so that nothing moves when the app takes over', () => {
    const blur = Number(/--top-blur:\s*(\d+)px/.exec(STYLE.slice(STYLE.indexOf('display-mode: standalone')))?.[1]);
    expect(TOOL).toContain(`const TOP_BLUR = ${blur};`);
  });
});
