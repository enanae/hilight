// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { endingMeaning, shownEndings } from '../src/text/analysers/korean-endings';

describe('Korean endings', () => {
  it('says what each ending and particle adds, in the order printed', () => {
    expect(shownEndings('었/EP 더니/EC')).toEqual([
      { text: '-었', meaning: 'past' },
      { text: '-더니', meaning: 'and then; but now' },
    ]);
    expect(shownEndings('이/VCP 라/EC')).toEqual([
      { text: '이', meaning: 'is' },
      { text: '-라', meaning: 'so; since it is' },
    ]);
  });

  it('reads the shapes an ending takes after a consonant or with -아 as the one ending', () => {
    expect(endingMeaning('았', 'EP')).toBe('past');
    expect(endingMeaning('으면서', 'EC')).toBe('while');
    expect(endingMeaning('을까', 'EF')).toBe(endingMeaning('ᆯ까', 'EF'));
    expect(endingMeaning('은', 'ETM')).toBe(endingMeaning('ᆫ', 'ETM'));
    // A particle's 은 is the topic, not the ending.
    expect(endingMeaning('은', 'JX')).toBe('topic; as for');
  });

  it('shows the contracted letters as the reader knows them, and leaves out the plain -다', () => {
    expect(shownEndings('ᆫ/ETM')).toEqual([{ text: '-ㄴ', meaning: 'that (did; is)' }]);
    expect(shownEndings('었/EP 다/EF')).toEqual([{ text: '-었', meaning: 'past' }]);
    expect(shownEndings('다/EF')).toBeNull();
    expect(shownEndings(undefined)).toBeNull();
  });

  it('reads an ending and the helping verb or bound noun written after it as one piece of grammar', () => {
    expect(shownEndings('어/EC 주/VX 지/EF')).toEqual([
      { text: '-어 주다', meaning: 'for someone' },
      { text: '-지', meaning: "you know; isn't it" },
    ]);
    expect(shownEndings('ᆯ/ETM 것/NNB 이/VCP 다/EF')).toEqual([{ text: '-ㄹ 것이다', meaning: 'will; is going to' }]);
    expect(shownEndings('ᆫ/ETM 채/NNB')).toEqual([{ text: '-ㄴ 채', meaning: 'still; as it is' }]);
  });

  it('reads -지 않 inside one word as -잖아 "you know", never "not" (hand check, 18 Dec 2026)', () => {
    expect(shownEndings('지/EC 않/VX 아/EF')).toEqual([{ text: '-잖아', meaning: 'you know' }]);
    expect(shownEndings('지/EC 않/VX 어요/EF')).toEqual([{ text: '-잖아요', meaning: 'you know (polite)' }]);
    // Before another ending it is still the helping verb: 죽지않고.
    expect(shownEndings('지/EC 않/VX 고/EC')?.[0]).toEqual({ text: '-지 않다', meaning: 'not' });
  });
});
