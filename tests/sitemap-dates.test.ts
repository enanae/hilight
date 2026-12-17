/**
 * The sitemap's "last changed" dates (tools/sitemap-dates.mjs, run at deploy): each address gets the day its own
 * files last changed, so Google can trust the dates.
 */
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { SITE, sourcesOf, withDates } from '../tools/sitemap-dates.mjs';

const { existsSync, readFileSync } = await vi.importActual<{
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
}>('node:fs');

const sitemap = new TextDecoder().decode(readFileSync('public/sitemap.xml'));
const addresses = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

describe('the sitemap dates', () => {
  it('know which files every address in the sitemap is made from', () => {
    expect(addresses).toContain(SITE);
    for (const address of addresses) {
      const sources = sourcesOf(address);
      expect(sources.length).toBeGreaterThan(0);
      for (const file of sources) expect(existsSync(file), `${file} for ${address}`).toBe(true);
    }
  });

  it('put each date right after its address, and leave out the ones with none', () => {
    const dates: Record<string, string> = { [`${SITE}features/`]: '2026-12-17' };
    const dated = withDates(sitemap, (address: string) => dates[address] ?? null);
    expect(dated).toContain(`<loc>${SITE}features/</loc>\n    <lastmod>2026-12-17</lastmod>`);
    expect(dated.match(/<lastmod>/g)).toHaveLength(1);
  });

  it('replace dates from an earlier run instead of adding more', () => {
    const once = withDates(sitemap, () => '2026-12-01');
    const twice = withDates(once, () => '2026-12-17');
    expect(twice.match(/<lastmod>/g)).toHaveLength(addresses.length);
    expect(twice).not.toContain('2026-12-01');
  });
});
