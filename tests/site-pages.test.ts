/**
 * The static site pages (Features, Languages, Compare, Help, Privacy), written by tools/site-pages/build.mjs into public/:
 * each one is found by search engines (in the sitemap, linked from index.html's noscript text), says what it is in
 * its own title and description, and links to the others and to the app.
 */
import { describe, expect, it, vi } from 'vitest';
import { LANGUAGE_SCORES } from '../src/app/language-scores';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const SITE = 'https://enanae.github.io/hilight/';
const PAGES = ['features', 'languages', 'compare', 'help', 'privacy'];

function read(path: string): string {
  return new TextDecoder().decode(readFileSync(path));
}

function parse(path: string): Document {
  return new DOMParser().parseFromString(read(path), 'text/html');
}

describe.each(PAGES)('the %s page', (slug) => {
  const page = parse(`public/${slug}/index.html`);
  const content = (selector: string) => page.querySelector(selector)?.getAttribute('content') ?? '';

  it('is in the sitemap and linked from the app page for crawlers', () => {
    expect(read('public/sitemap.xml')).toContain(`<loc>${SITE}${slug}/</loc>`);
    expect(parse('index.html').querySelector(`noscript a[href="${slug}/"]`)).not.toBeNull();
  });

  it('names its own address and has a heading, a title and a description that fit in search results', () => {
    expect(page.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}${slug}/`);
    expect(content('meta[property="og:url"]')).toBe(`${SITE}${slug}/`);
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(page.title.length).toBeGreaterThan(10);
    expect(content('meta[name="description"]').length).toBeGreaterThan(50);
    expect(content('meta[name="description"]').length).toBeLessThanOrEqual(160);
    expect(content('meta[name="robots"]')).toBe('max-image-preview:large');
  });

  it('tells search engines where it sits on the site: HiLight, then the page', () => {
    const scripts = [...page.querySelectorAll('script[type="application/ld+json"]')];
    const trail = scripts.map((s) => JSON.parse(s.textContent ?? '')).find((data) => data['@type'] === 'BreadcrumbList');
    expect(trail?.['@context']).toBe('https://schema.org');
    expect(trail?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'HiLight', item: SITE },
      { '@type': 'ListItem', position: 2, name: page.querySelector('header a.here')?.textContent, item: `${SITE}${slug}/` },
    ]);
  });

  it('links to the app and to every other page', () => {
    const links = [...page.querySelectorAll('header a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('../');
    for (const other of PAGES) expect(links).toContain(`../${other}/`);
  });
});

describe('the Help page', () => {
  it('lists the keyboard shortcuts the app has', () => {
    const help = read('public/help/index.html');
    for (const label of ['Space', 'Esc', '<kbd>R</kbd>', '<kbd>?</kbd>']) expect(help).toContain(label);
  });

  // The page is written from src/app/shortcuts.ts, but the written page is committed: a key changed in the app without
  // running tools/site-pages/build.mjs again would leave the site promising the old key (promise E-107, 17 Dec).
  it('lists exactly the keys the app has, section by section, as the in-app Help lists them', async () => {
    const { SHORTCUTS, SHORTCUT_SECTIONS } = await import('../src/app/shortcuts');
    const cards = [...parse('public/help/index.html').querySelectorAll('.card')].filter((card) => card.querySelector('table.keys'));
    const onSite = cards.map((card) => ({
      section: card.querySelector('h3')?.textContent,
      keys: [...card.querySelectorAll('table.keys tr')].map((row) => [row.querySelector('kbd')?.textContent, row.querySelectorAll('td')[1]?.textContent]),
    }));
    const inApp = SHORTCUT_SECTIONS.map((section) => ({ section, keys: SHORTCUTS.filter((s) => s.section === section).map((s) => [s.label, s.help]) }));
    expect(onSite).toEqual(inApp);
  });
});

describe('the Privacy page', () => {
  // Launch checklist 5.1: every way something leaves the device is named, the ones that happen only on request too.
  it('names every service, Listen’s online voices and the share sheet included', () => {
    const privacy = parse('public/privacy/index.html');
    const services = [...privacy.querySelectorAll('.service h3')].map((h) => h.firstChild?.textContent?.trim());
    expect(services).toEqual(['Wiktionary', 'GoatCounter', 'GitHub', 'Google Translate', 'Online voices', 'An app you choose']);
  });
});

describe('the Languages page', () => {
  const rows = [...parse('public/languages/index.html').querySelectorAll('table.langs tr')].slice(1);
  const cellOf = (language: string, column: number) =>
    rows.find((row) => row.querySelector('td.lang b')?.textContent === language)?.querySelectorAll('td')[column]?.textContent ?? '';

  it('has one row for every reading language the app has', () => {
    expect(rows).toHaveLength(Object.keys(LANGUAGE_SCORES).length);
  });

  it('follows the files the app loads: no word families for Thai, no conjugation tables for Chinese', () => {
    // Column 5 is Word families, column 4 Conjugation tables (column 0 is the language).
    expect(cellOf('Thai', 5)).toBe('–');
    expect(cellOf('Spanish', 5)).toBe('✓');
    expect(cellOf('Chinese', 4)).toContain('verbs are not conjugated');
  });
});

describe('the Features page', () => {
  it('leaves no empty cell in its grid of cards on a laptop, three to a row', () => {
    const cards = [...(parse('public/features/index.html').querySelector('.grid')?.children ?? [])];
    expect(cards.length).toBeGreaterThan(10);
    const empty: string[] = [];
    let taken = 0;
    for (const card of cards) {
      const span = card.classList.contains('full') ? 3 : card.classList.contains('wide') ? 2 : 1;
      if (taken + span > 3) empty.push(`${3 - taken} before “${card.querySelector('h3')?.textContent}”`);
      taken = (taken + span > 3 ? span : taken + span) % 3;
    }
    if (taken > 0) empty.push(`${3 - taken} at the end`);
    expect(empty).toEqual([]);
  });
});

describe('read aloud on the site pages', () => {
  it('is not promised to stay on the device, since Listen uses an online voice where the browser has no other', () => {
    // src/sound/speech.ts (listenVoice) takes an online voice when the device has none for the language; the Privacy
    // page says so. The Features page said "by your device’s voice" (17 Dec 2026).
    expect(parse('public/privacy/index.html').body.textContent).toContain('Online voices');
    expect(parse('public/features/index.html').body.textContent).not.toMatch(/device[’']s voice/);
  });
});
