// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { characterParts } from '../src/text/character-parts';

describe('the parts of a word written in characters (first-page check, 8 Dec 2026)', () => {
  it('gives a Japanese or Chinese word written only in characters its characters', () => {
    expect(characterParts('ja', '暮方')).toEqual(['暮', '方']);
    expect(characterParts('zh', '高角羚')).toEqual(['高', '角', '羚']);
  });

  it('gives nothing for one character, kana, other languages or long runs', () => {
    expect(characterParts('ja', '暮')).toBeUndefined();
    expect(characterParts('ja', '打砕いて')).toBeUndefined();
    expect(characterParts('ko', '學校')).toBeUndefined();
    expect(characterParts('zh', '中華人民共和')).toBeUndefined();
  });
});
