/**
 * What search engines, AI assistants and link previews read about HiLight: index.html's head tags,
 * its structured summary, the text in <noscript> (crawlers that do not run the script see only that)
 * and public/sitemap.xml. They must all name the same address and say the same thing.
 */
import { describe, expect, it, vi } from 'vitest';
import { LANGUAGE_SCORES, isBeta } from '../src/app/language-scores';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

function read(path: string): string {
  return new TextDecoder().decode(readFileSync(path));
}

const page = new DOMParser().parseFromString(read('index.html'), 'text/html');

function attribute(selector: string, name: string): string {
  const element = page.querySelector(selector);
  if (!element) throw new Error(`index.html has no ${selector}`);
  return element.getAttribute(name) ?? '';
}

function structuredSummary(): Record<string, unknown> {
  return JSON.parse(page.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}');
}

describe('what search engines and AI assistants read', () => {
  const address = attribute('link[rel="canonical"]', 'href');
  const description = attribute('meta[name="description"]', 'content');

  it('names the live site, the same everywhere', () => {
    expect(address).toBe('https://enanae.github.io/hilight/');
    expect(attribute('meta[property="og:url"]', 'content')).toBe(address);
    expect(structuredSummary().url).toBe(address);
    expect(read('public/sitemap.xml')).toContain(`<loc>${address}</loc>`);
    expect(attribute('meta[property="og:image"]', 'content').startsWith(address)).toBe(true);
    // Indexed, with the preview picture allowed to show large (Discover and image previews).
    expect(attribute('meta[name="robots"]', 'content')).toBe('max-image-preview:large');
  });

  it('gives the title and the description in the words people search with', () => {
    expect(page.querySelector('title')?.textContent).toContain('learn a language by reading EPUB books');
    for (const words of ['learn a language by reading', 'EPUB', 'Free', 'no account']) expect(description).toContain(words);
    expect(attribute('meta[property="og:description"]', 'content')).toBe(description);
    expect(structuredSummary().description).toBe(description);
  });

  it('keeps the description within the length search engines show (Bing flags under 25 or over 160 characters)', () => {
    expect(description.length).toBeGreaterThanOrEqual(25);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it('shows crawlers that do not run the script the start screen’s text, not only that it needs JavaScript', () => {
    const text = page.querySelector('noscript')?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Read books in the language you are learning');
    expect(text).toContain('HiLight remembers your words across every book');
    expect(text).toContain('needs JavaScript');
  });

  it('gives crawlers that do not run the script a main heading, as the app’s header does', () => {
    expect(page.querySelector('noscript h1')?.textContent).toBe('HiLight');
  });

  it('is a free web app in the structured summary', () => {
    const summary = structuredSummary();
    expect(summary['@type']).toBe('WebApplication');
    expect(summary.isAccessibleForFree).toBe(true);
    expect((summary.featureList as string[]).join(' ')).toContain(`Works in ${Object.keys(LANGUAGE_SCORES).length} languages, all well tested`);
    // The words say so of every language, so none may be in beta.
    expect(Object.keys(LANGUAGE_SCORES).filter(isBeta)).toEqual([]);
  });
});
