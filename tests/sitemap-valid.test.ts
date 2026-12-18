/**
 * The sitemap Google reads (public/sitemap.xml, dated at deploy by tools/sitemap-dates.mjs) follows the sitemap
 * protocol (https://www.sitemaps.org/protocol.html). Search Console said "Sitemap could not be read" on 14 Dec 2026;
 * the file was valid then, but nothing checked that it stays so.
 */
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { SITE, withDates } from '../tools/sitemap-dates.mjs';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const MOST_ADDRESSES = 50_000;
const MOST_BYTES = 50 * 1024 * 1024;

const bytes = readFileSync('public/sitemap.xml');
const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const deployed = withDates(source, () => '2026-12-18');

function parse(xml: string): Document {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

function childNames(element: Element): string[] {
  return [...element.children].map((child) => child.localName);
}

describe.each([
  ['as written', source],
  ['as deployed, with dates', deployed],
])('the sitemap %s', (_, xml: string) => {
  const document = parse(xml);
  const root = document.documentElement;
  const urls = [...root.children];
  const addresses = urls.map((url) => url.getElementsByTagNameNS(NAMESPACE, 'loc')[0]?.textContent?.trim() ?? '');

  it('is well-formed XML that starts with its declaration, with no byte-order mark', () => {
    expect(document.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
  });

  it('is a <urlset> in the sitemap namespace, holding only <url> entries', () => {
    expect(root.localName).toBe('urlset');
    expect(root.namespaceURI).toBe(NAMESPACE);
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.length).toBeLessThanOrEqual(MOST_ADDRESSES);
    for (const url of urls) {
      expect(url.localName).toBe('url');
      expect(url.namespaceURI).toBe(NAMESPACE);
    }
  });

  it('gives each entry one full address on this site, and at most a date', () => {
    for (const url of urls) {
      const names = childNames(url);
      expect(names.filter((name) => name === 'loc')).toHaveLength(1);
      expect(names.every((name) => name === 'loc' || name === 'lastmod')).toBe(true);
    }
    for (const address of addresses) {
      expect(address.startsWith(SITE), address).toBe(true);
      expect(new URL(address).href, address).toBe(address);
    }
    expect(new Set(addresses).size).toBe(addresses.length);
  });

  it('writes its dates as plain days', () => {
    for (const date of root.getElementsByTagNameNS(NAMESPACE, 'lastmod')) {
      expect(date.textContent).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe('the sitemap file', () => {
  it('is UTF-8 with no byte-order mark, and within the size Google reads', () => {
    expect([...bytes.slice(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.length).toBeLessThan(MOST_BYTES);
  });
});
