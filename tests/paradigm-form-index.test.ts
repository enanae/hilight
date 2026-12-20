// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { PARADIGM_LANGUAGES, lemmasInIndex, makeFormIndex, parseParadigms } from '../src/forms/paradigms';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

const SAMPLE = ['@verb ind.pres.1s ind.pres.2s inf', '@noun sg pl', 'tener\tverb\t3go 1ienes =', 'casa\tnoun\t= 4s', 'casa\tverb\t3o - =', 'Haus\tnoun\t= 1äuser'].join('\n');

describe('the index of every form made beside the page (makeFormIndex)', () => {
  it('finds the words of a form as the page-made index does, and nothing for a form no table has', () => {
    const index = makeFormIndex(SAMPLE);
    expect(lemmasInIndex(index, 'tengo')).toEqual(['tener']);
    expect(lemmasInIndex(index, 'casa')).toEqual(['casa']);
    expect(lemmasInIndex(index, 'häuser')).toEqual(['Haus']);
    expect(lemmasInIndex(index, 'cas')).toEqual([]);
    expect(lemmasInIndex(index, 'casas~')).toEqual([]);
    expect(lemmasInIndex(index, '')).toEqual([]);
  });

  // Every language's whole real table: the index made aside must answer every form exactly as the old one did.
  describe('every language with a table file', { timeout: 60_000 }, () => {
    for (const language of PARADIGM_LANGUAGES) {
      it(language, () => {
        const text = new TextDecoder().decode(gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`)));
        const inPage = parseParadigms(text);
        const index = makeFormIndex(text);
        const keys = index.text.split('\n').map((line) => line.slice(0, line.indexOf('\t')));
        expect(new Set(keys).size).toBe(keys.length);
        for (const key of keys) expect(lemmasInIndex(index, key)).toEqual(inPage.lemmasOf(key));
        for (const form of ['fue', 'Häuser', 'went', 'nothing-like-this', 'zzzz', 'a']) expect(lemmasInIndex(index, form.toLowerCase())).toEqual(inPage.lemmasOf(form));
      });
    }
  });
});
