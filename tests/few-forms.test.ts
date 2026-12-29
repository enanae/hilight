// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { countForms, fewForms } from '../src/forms/few-forms';
import { layParadigm } from '../src/forms/paradigm-layout';
import { parseParadigms, type Paradigm } from '../src/forms/paradigms';

const tableOf = (language: string) => parseParadigms(strFromU8(gunzipSync(new Uint8Array(readFileSync(new URL(`../public/forms/paradigms.${language}.txt.gz`, import.meta.url)) as ArrayLike<number>))));

function laid(language: string, word: string, kind: Paradigm['kind']) {
  const paradigm = tableOf(language).of(word).find((one) => one.kind === kind);
  expect(paradigm, `${language}: ${word}`).toBeDefined();
  return [layParadigm(language, paradigm!, () => 0)!];
}

/** The app's own tables: a made-up one hid that every language orders its persons in another way (code review, 29 Dec 2026). */
describe('the few forms that say most about a word', () => {
  it.each([
    ['es', 'cantar', ['canta', 'cantó', 'cantaba']],
    ['ar', 'كتب', ['كَتَبَ', 'يَكْتُبُ']],
    ['ru', 'читать', ['читает', 'читал']],
    ['uk', 'читати', ['читає', 'читатиме', 'читав']],
    ['hi', 'होना', ['है', 'था', 'होता']],
    ['de', 'gehen', ['geht', 'ging']],
  ])('are the ones for “he” of a verb, one for each of its first tenses: %s %s', (language, verb, forms) => {
    expect(fewForms(laid(language, verb, 'verb'))).toEqual(forms);
  });

  it('are the first ones of a word that has no persons', () => {
    expect(fewForms(laid('es', 'casa', 'noun'))).toEqual(['casa', 'casas']);
    expect(fewForms(laid('en', 'go', 'verb'))).toEqual(['go', 'goes', 'going', 'went']);
    expect(fewForms(laid('de', 'klein', 'adj'))).toContain('kleiner');
  });

  it('are none where there is no table', () => {
    expect(fewForms([])).toEqual([]);
    expect(countForms([])).toBe(0);
  });
});
