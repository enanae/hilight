import { describe, expect, it, vi } from 'vitest';
import { parseFamilies, parseFamiliesInSlices } from '../src/families/families';

describe('a family file read table by table, in slices', () => {
  it('gives the same data as reading it in one go, in every language with a family file', async () => {
    // Node's modules through vitest, as the app's type check has no Node types (arabic-vowels.test.ts does the same).
    const { readFileSync, readdirSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array; readdirSync(path: string): string[] }>('node:fs');
    const { gunzipSync } = await vi.importActual<{ gunzipSync(data: Uint8Array): { toString(): string } }>('node:zlib');
    const files = readdirSync('public/families').filter((name) => name.endsWith('.json.gz'));
    expect(files.length).toBeGreaterThan(5);
    for (const name of files) {
      const text = gunzipSync(readFileSync(`public/families/${name}`)).toString();
      expect(JSON.stringify(await parseFamiliesInSlices(text)), name).toBe(JSON.stringify(parseFamilies(text)));
    }
  }, 60_000);

  it('keeps strings with braces, commas, colons and escaped quotes whole', async () => {
    const text = JSON.stringify({ format: 1, kind: 'roots', words: { 'a,b': { m: 'x: "y" {z}, [w]' } }, roots: [1, { '}': '\\\\' }] });
    expect(JSON.stringify(await parseFamiliesInSlices(text))).toBe(JSON.stringify(JSON.parse(text)));
  });

  it('leaves no inherited keys, so "constructor" is no word', async () => {
    const data = (await parseFamiliesInSlices(JSON.stringify({ kind: 'roots', words: { casa: { p: ['cas'] } } }))) as unknown as { words: Record<string, unknown> };
    expect(data.words.constructor).toBeUndefined();
  });

  it('reads a large table in pieces, so that no one parse holds the page (the Spanish words table was one 2 MB parse)', async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
    const { gunzipSync } = await vi.importActual<{ gunzipSync(data: Uint8Array): { toString(): string } }>('node:zlib');
    const text = gunzipSync(readFileSync('public/families/es.json.gz')).toString();
    const parse = vi.spyOn(JSON, 'parse');
    try {
      await parseFamiliesInSlices(text);
      const longest = Math.max(...parse.mock.calls.map(([raw]) => String(raw).length));
      expect(longest).toBeLessThan(300_000);
    } finally {
      parse.mockRestore();
    }
  });

  it('gives the same table read in pieces as in one go, with odd keys and a key given twice', async () => {
    const text = '{"format":1,"words":{"__proto__":{"p":["x"]},"a,b":{"m":"x: \\"y\\" {z}"},"1":[1,2],"c":{"p":["c"]},"c":{"p":["d"]},"constructor":0}}';
    const data = (await parseFamiliesInSlices(text, 10)) as unknown as { words: Record<string, unknown> };
    expect(JSON.stringify(data)).toBe(JSON.stringify(parseFamilies(text)));
    expect(Object.keys(data.words)).toEqual(Object.keys((parseFamilies(text) as unknown as { words: object }).words));
    expect(Object.getPrototypeOf(data.words)).toBeNull();
  });
});
