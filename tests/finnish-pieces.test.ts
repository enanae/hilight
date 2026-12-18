import { describe, expect, it } from 'vitest';
import { finnishSplit } from '../src/text/finnish-pieces';

describe('the endings Finnish writes after a word (Ane, 18 Dec 2026)', () => {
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
});
