// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isTakenApart, nounOfBook, wholeNoun } from '../src/text/analysers/korean-book-nouns';
import type { KiwiMorpheme } from '../src/text/analysers/korean-kiwi';

const pieces = (...given: [string, string, number, number][]): KiwiMorpheme[] => given.map(([str, tag, position, length]) => ({ str, tag, position, length }));

/**
 * 28 Dec 2026: 41 words of the Korean starter book are read anew, all of them right. On 5,400 sentences of the treebanks
 * GSD and PUD, read as one book, one word is (아이 데리고, "child", which was "oh my"), and it is right.
 */
describe('a noun of the book that Kiwi takes apart in some of its sentences', () => {
  it('is one noun when the book has it whole in at least three uses and three quarters of them', () => {
    expect(nounOfBook({ uses: 25, whole: { NNG: 22, NNP: 0 }, takenApart: 3 })).toBe('NNG');
    expect(nounOfBook({ uses: 8, whole: { NNG: 1, NNP: 6 }, takenApart: 1 })).toBe('NNP');
    expect(nounOfBook({ uses: 3, whole: { NNG: 2, NNP: 0 }, takenApart: 1 })).toBeNull();
    expect(nounOfBook({ uses: 10, whole: { NNG: 6, NNP: 0 }, takenApart: 4 })).toBeNull();
  });

  it('is left alone where Kiwi never takes it apart', () => {
    expect(nounOfBook({ uses: 10, whole: { NNG: 9, NNP: 0 }, takenApart: 0 })).toBeNull();
  });

  it('tells a word taken apart (바나 + 나, 지 + 네) from one that may be two (길 + 이)', () => {
    expect(isTakenApart(pieces(['바나', 'NNG', 0, 2], ['나', 'JC', 2, 1]), 0, 3)).toBe(true);
    expect(isTakenApart(pieces(['지', 'NP', 0, 1], ['네', 'XSN', 1, 1]), 0, 2)).toBe(true);
    expect(isTakenApart(pieces(['길', 'NNG', 0, 1], ['이', 'JKS', 1, 1]), 0, 2)).toBe(false);
  });

  it('takes one noun of the whole length as whole', () => {
    expect(wholeNoun(pieces(['지네', 'NNG', 0, 2]), 2)).toBe('NNG');
    expect(wholeNoun(pieces(['지', 'NP', 0, 1], ['네', 'XSN', 1, 1]), 2)).toBeNull();
  });
});
