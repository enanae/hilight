// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { toSimplified } from '../src/text/simplified';

describe('Traditional Chinese for the translation model', () => {
  it('writes Traditional characters in Simplified', () => {
    expect(toSimplified('他們覺得臺灣的鳳梨酥很好吃。')).toBe('他们觉得台湾的凤梨酥很好吃。');
    expect(toSimplified('我騎機車去捷運站買便當')).toBe('我骑机车去捷运站买便当');
  });

  it('gives two Traditional characters that merged in Simplified the same form', () => {
    expect(toSimplified('頭髮')).toBe('头发');
    expect(toSimplified('發現')).toBe('发现');
  });

  it('leaves Simplified text, punctuation and other scripts as they are', () => {
    const text = '我们打电话给他，这个问题很难。Hello 123';
    expect(toSimplified(text)).toBe(text);
  });

  it('leaves characters that are also Simplified as they are', () => {
    expect(toSimplified('著作')).toBe('著作');
  });
});
