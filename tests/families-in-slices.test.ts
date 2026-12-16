import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseFamilies, parseFamiliesInSlices } from '../src/families/families';

describe('a family file read table by table, in slices', () => {
  it('gives the same data as reading it in one go (the Spanish file)', async () => {
    const text = gunzipSync(readFileSync('public/families/es.json.gz')).toString();
    expect(JSON.stringify(await parseFamiliesInSlices(text))).toBe(JSON.stringify(parseFamilies(text)));
  });

  it('keeps strings with braces, commas, colons and escaped quotes whole', async () => {
    const text = JSON.stringify({ format: 1, kind: 'roots', words: { 'a,b': { m: 'x: "y" {z}, [w]' } }, roots: [1, { '}': '\\\\' }] });
    expect(JSON.stringify(await parseFamiliesInSlices(text))).toBe(JSON.stringify(JSON.parse(text)));
  });

  it('leaves no inherited keys, so "constructor" is no word', async () => {
    const data = (await parseFamiliesInSlices(JSON.stringify({ kind: 'roots', words: { casa: { p: ['cas'] } } }))) as unknown as { words: Record<string, unknown> };
    expect(data.words.constructor).toBeUndefined();
  });
});
