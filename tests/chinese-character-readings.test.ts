import { describe, expect, it } from 'vitest';
import { characterReadingHere } from '../src/text/analysers/chinese-character-readings';

describe('how a Chinese character is read beside its neighbours', () => {
  it('reads a measure word after a number', () => {
    expect(characterReadingHere('只', '一', '猫', ['zhǐ', 'zhī'])).toBe('zhī');
    expect(characterReadingHere('只', '他', '有', ['zhǐ', 'zhī'])).toBeUndefined();
    expect(characterReadingHere('行', '兩', '字', ['xíng', 'háng'])).toBe('háng');
  });

  it('reads 曾 as "once", not the family name', () => {
    expect(characterReadingHere('曾', '他', '說', ['zēng', 'céng'])).toBe('céng');
  });
});
