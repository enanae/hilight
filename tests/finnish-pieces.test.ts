import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { finnishSplit, finnishVerbEnding } from '../src/text/finnish-pieces';

const FORMS: Record<string, string[]> = { talossa: ['talo'], on: ['olla'], voi: ['voida'], hauski: [], vanha: ['vanha'], maahan: ['maa'], onhan: ['olla'] };
const table = { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => FORMS[key] ?? null };

describe('the endings Finnish writes after a word (Ane, 18 Dec 2026)', () => {
  beforeEach(() => setFormTable('fi', table));
  afterEach(() => setFormTable('fi', null));

  it('takes off particles and the ending for whose it is', () => {
    expect(finnishSplit('talossanikin', 'talo')).toEqual({ core: 'talossa', ends: [{ text: '-ni', meaning: 'my' }, { text: '-kin', meaning: 'too, also' }] });
    expect(finnishSplit('Onko', 'olla')).toEqual({ core: 'on', ends: [{ text: '-ko', meaning: 'makes it a question' }] });
    expect(finnishSplit('kotimme', 'koti')).toEqual({ core: 'koti', ends: [{ text: '-mme', meaning: 'our' }] });
  });
  it('never cuts the dictionary form itself, or a case ending', () => {
    expect(finnishSplit('lapsikin', 'lapsi')).toEqual({ core: 'lapsi', ends: [{ text: '-kin', meaning: 'too, also' }] });
    expect(finnishSplit('kaksi', 'kaksi')).toBeNull();
    expect(finnishSplit('rangaistuksi', 'rangaistus')).toBeNull();
  });

  it('cuts only where the word left is a form of the lemma, and no "our" off a verb (held-out check, 18 Dec 2026)', () => {
    expect(finnishSplit('hauskin', 'hauska')).toBeNull(); // "funniest", not hauska + -kin
    expect(finnishSplit('vanhan', 'vanha')).toBeNull(); // "of the old", not vanha + -han
    expect(finnishSplit('voimme', 'voida', 'Verb')).toBeNull(); // "we can"
  });

  it('reads "into" as the word\'s own form, not as "you know" (28 Dec 2026)', () => {
    expect(finnishSplit('maahan', 'maa', 'Noun')).toBeNull();
    expect(finnishSplit('maahankin', 'maa', 'Noun')).toEqual({ core: 'maahan', ends: [{ text: '-kin', meaning: 'too, also' }] });
    expect(finnishSplit('onhan', 'olla', 'Verb')).toEqual({ core: 'on', ends: [{ text: '-han', meaning: 'you know' }] });
  });

  it('names the verb endings the table of forms lacks (28 Dec 2026)', () => {
    expect(finnishVerbEnding('Käyttämättä', 'käyttää', 'Verb')).toEqual([{ text: 'käyttä', meaning: null }, { text: '-mättä', meaning: 'without doing' }]);
    expect(finnishVerbEnding('kieltämiseksi', 'kieltäminen', 'Noun')?.[1]).toEqual({ text: '-miseksi', meaning: 'in order to do' });
    expect(finnishVerbEnding('ihmiseksi', 'ihminen', 'Noun')).toBeNull(); // "into a human"
    expect(finnishVerbEnding('välttämättä', 'välttämättä', 'Adverb')).toBeNull(); // "absolutely", a word of its own
  });
});
