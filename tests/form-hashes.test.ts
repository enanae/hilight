// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { PARADIGM_LANGUAGES, everyForm, parseParadigms } from '../src/forms/paradigms';
import { ARABIC_MARKS } from '../src/text/arabic-marks';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');

const SAMPLE = ['@verb ind.pres.1s ind.pres.2s inf', '@noun sg pl', 'tener\tverb\t3go 1ienes =', 'casa\tnoun\t= 4s', 'casa\tverb\t3o - =', 'Haus\tnoun\t= 1äuser', 'vacío\tnoun\t= -/4as'].join('\n');

const keyOf = (form: string) => form.toLowerCase().replace(ARABIC_MARKS, '');

/** The index as it was made before 20 Dec 2026, from each word's tables: every form's key to its words, in file order. */
function referenceIndex(text: string): Map<string, string[]> {
  const table = parseParadigms(text);
  const index = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab <= 0 || line.startsWith('#') || line.startsWith('@') || line.startsWith('!')) continue;
    const spelled = line.slice(0, tab);
    const word = /^[\u0600-\u06ff]/u.test(spelled) ? spelled.replace(ARABIC_MARKS, '') : spelled;
    if (seen.has(word)) continue;
    seen.add(word);
    for (const paradigm of table.of(word).filter((one) => one.word.replace(ARABIC_MARKS, '') === word || one.word === word)) {
      for (const form of everyForm(paradigm)) {
        const list = index.get(keyOf(form));
        if (!list) index.set(keyOf(form), [word]);
        else if (!list.includes(word)) list.push(word);
      }
    }
  }
  return index;
}

describe('the index of every form, kept as hashes (form-hashes.ts)', () => {
  it('finds the words of a form in any case, and nothing for a form no table has', () => {
    const table = parseParadigms(SAMPLE);
    expect(table.lemmasOf('tengo')).toEqual(['tener']);
    expect(table.lemmasOf('Tienes')).toEqual(['tener']);
    expect(table.lemmasOf('casa')).toEqual(['casa']);
    expect(table.lemmasOf('caso')).toEqual(['casa']);
    expect(table.lemmasOf('Häuser')).toEqual(['Haus']);
    expect(table.lemmasOf('vacías')).toEqual([]);
    expect(table.lemmasOf('cas')).toEqual([]);
    expect(table.lemmasOf('')).toEqual([]);
  });

  // Every language's whole real table: each form finds exactly the words the index made before found, in the same order.
  describe('every language with a table file', { timeout: 120_000 }, () => {
    for (const language of PARADIGM_LANGUAGES) {
      it(language, () => {
        const text = new TextDecoder().decode(gunzipSync(readFileSync(`public/forms/paradigms.${language}.txt.gz`)));
        const table = parseParadigms(text);
        const reference = referenceIndex(text);
        const wrong: string[] = [];
        for (const [key, words] of reference) {
          const found = table.lemmasOf(key);
          if (found.join('|') !== words.join('|')) wrong.push(`${key}: ${found.join(',')} (was ${words.join(',')})`);
        }
        expect(wrong.slice(0, 10)).toEqual([]);
        expect(table.lemmasOf('nothing-like-this')).toEqual([]);
      });
    }
  });
});
