// @vitest-environment node
/** The dev site (docs/dev-site.md): marked in every place, and nothing of it in the live site. */
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error: the project has no types for jsdom.
import { JSDOM as UntypedJSDOM } from 'jsdom';

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

// @ts-expect-error: a plain JavaScript tool, with no types of its own.
const { markAppPage, hideFromSearch, markManifest } = (await import('../tools/dev-site/mark.mjs')) as {
  markAppPage(html: string, firstPage: string): string;
  hideFromSearch(html: string): string;
  markManifest(json: string): string;
};

const JSDOM = UntypedJSDOM as new (html: string, options: object) => { window: Window & typeof globalThis };

const read = (path: string) => readFileSync(path, 'utf8');
const livePage = read('index.html');
const devPage = markAppPage(livePage, read('tools/dev-site/first-page.html'));

/** The dev site's page as a browser shows it, before the app itself has run. */
function visit(prepare: (window: Window & typeof globalThis) => void = () => {}): Document {
  const firstPageOnly = devPage.replace(/<script(?! id="dev-first-page-script")[\s\S]*?<\/script>/g, '');
  const { window } = new JSDOM(firstPageOnly, { url: 'https://dev.example/hilight/', runScripts: 'dangerously', beforeParse: prepare });
  return window.document;
}

const firstPage = (document: Document) => document.getElementById('dev-first-page');

describe('the dev site', () => {
  it('has its own name in the tab and on the Home Screen', () => {
    expect(devPage).toContain('<title>HiLight dev</title>');
    expect(devPage).toContain('<meta name="apple-mobile-web-app-title" content="HiLight dev" />');
    expect(JSON.parse(markManifest(read('public/manifest.webmanifest')))).toMatchObject({ name: 'HiLight dev', short_name: 'HiLight dev', start_url: './?icon=3' });
  });

  it('is left out of search engines on every page', () => {
    for (const html of [devPage, ...['help', 'features', 'compare', 'languages', 'privacy'].map((page) => hideFromSearch(read(`public/${page}/index.html`)))]) {
      expect(html.match(/<meta name="robots"[^>]*>/g)).toEqual(['<meta name="robots" content="noindex, nofollow" />']);
      expect(html).not.toMatch(/rel="canonical"|google-site-verification/);
    }
  });

  it('shows its first page on a first visit, with the live site as the main way on', () => {
    const document = visit();
    expect(firstPage(document)?.querySelector('a')?.getAttribute('href')).toBe('https://enanae.github.io/hilight/');
    firstPage(document)?.querySelector('button')?.click();
    expect(firstPage(document)).toBeNull();
    expect(document.defaultView?.localStorage.getItem('dev-site-opened')).toBe('yes');
  });

  it('leaves the first page out after that, and for a browser driven by a program', () => {
    expect(firstPage(visit((window) => window.localStorage.setItem('dev-site-opened', 'yes')))).toBeNull();
    expect(firstPage(visit((window) => Object.defineProperty(window.navigator, 'webdriver', { value: true })))).toBeNull();
  });
});

describe('the Home Screen test', () => {
  const page = read('tools/dev-site/home-screen-test.html');
  const open = (standalone: boolean, cookies: string[] = []) => {
    const { window } = new JSDOM(page, {
      url: 'https://dev.example/hilight/home-screen-test/',
      runScripts: 'dangerously',
      beforeParse: (view: Window & typeof globalThis) => {
        Object.assign(view, { matchMedia: () => ({ matches: standalone }) });
        for (const cookie of cookies) view.document.cookie = cookie;
      },
    });
    return window.document;
  };
  const result = (document: Document) => document.getElementById('result')?.textContent;

  it('finds the made-up words that were copied, and says so when none were', () => {
    const cookies = open(false).cookie.split('; ');
    expect(result(open(true, cookies))).toContain('3,000 words: all are here');
    expect(result(open(true, cookies.slice(0, -1)))).toContain('3,000 words: not here');
    expect(result(open(true))).toContain('90 words: not here');
  });

  it('is left out of search engines and stores nothing beside its cookies', () => {
    expect(page).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(page).not.toMatch(/localStorage|indexedDB/);
  });
});

describe('the live site', () => {
  it('has nothing of the dev site', () => {
    expect(__DEV_COMMIT__).toBe('');
    expect(livePage).not.toMatch(/dev-first-page|HiLight dev|noindex/);
    expect(read('.github/workflows/deploy.yml')).not.toMatch(/dev-site|HILIGHT_DEV_COMMIT/);
  });
});
