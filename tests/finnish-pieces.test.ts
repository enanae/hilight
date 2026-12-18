import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { finnishSplit } from '../src/text/finnish-pieces';

const FORMS: Record<string, string[]> = { talossa: ['talo'], on: ['olla'], voi: ['voida'], hauski: [], vanha: ['vanha'] };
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
});
