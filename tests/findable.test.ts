/**
 * What search engines, AI assistants and link previews read about HiLight: index.html's head tags,
 * its structured summary, the text in <noscript> (crawlers that do not run the script see only that)
 * and public/sitemap.xml. They must all name the same address and say the same thing.
 */
import { describe, expect, it, vi } from 'vitest';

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
  });

  it('gives one description, the start screen’s own words', () => {
    expect(description).toContain('Read books in the language you are learning.');
    expect(attribute('meta[property="og:description"]', 'content')).toBe(description);
    expect(structuredSummary().description).toBe(description);
  });

  it('shows crawlers that do not run the script what HiLight is, not only that it needs JavaScript', () => {
    const fallback = new DOMParser().parseFromString(page.querySelector('noscript')?.textContent ?? '', 'text/html');
    const text = fallback.body.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Read books in the language you are learning');
    expect(text).toContain(description.replace('Read books in the language you are learning. ', ''));
    expect(text).toContain('needs JavaScript');
  });

  it('is a free web app in the structured summary', () => {
    const summary = structuredSummary();
    expect(summary['@type']).toBe('WebApplication');
    expect(summary.isAccessibleForFree).toBe(true);
  });
});
