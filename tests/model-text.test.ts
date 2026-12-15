// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { asEngineReadsIt, asModelReadsIt } from '../src/translate/model-text';

describe('text as the translation engine reads it', () => {
  it('leaves out Arabic vowel marks, the dagger alif and tatweel, keeping the letters and hamza', () => {
    expect(asEngineReadsIt('أَنَا أَقْطَعُ المَلْفُوفَ.', 'ar')).toBe('أنا أقطع الملفوف.');
    expect(asEngineReadsIt('هٰذا كتـــاب', 'ar')).toBe('هذا كتاب');
    expect(asEngineReadsIt('سُؤَال', 'ar-EG')).toBe('سؤال');
  });

  it('keeps marks in other languages', () => {
    expect(asEngineReadsIt('Hikâyeler', 'tr')).toBe('Hikâyeler');
    expect(asEngineReadsIt('Tiếng Việt', 'vi')).toBe('Tiếng Việt');
  });

  it('takes out characters that print nothing but split a word, and reads a no-break space as a space', () => {
    expect(asEngineReadsIt('Ver­gangen​heit﻿', 'de')).toBe('Vergangenheit');
    expect(asEngineReadsIt('— Hyvä on, sanoi hän.', 'fi')).toBe('— Hyvä on, sanoi hän.');
  });

  it('gives the on-device model Chinese in Simplified characters, as before', () => {
    expect(asModelReadsIt('這個問題', 'zh')).toBe('这个问题');
    expect(asEngineReadsIt('這是什麼', 'zh')).toBe('這是什麼');
  });

  it('writes digits of other scripts as 0 to 9, which the engine reads right (Round 14, 15 Dec 2026)', () => {
    expect(asEngineReadsIt('वर्ष २००३ - ०४ में', 'hi')).toBe('वर्ष 2003 - 04 में');
    expect(asEngineReadsIt('عام ١٩٩٥ و۲۰۰۴', 'ar')).toBe('عام 1995 و2004');
    expect(asEngineReadsIt('ปี ๒๕๖๗', 'th')).toBe('ปี 2567');
    expect(asEngineReadsIt('1.4 million', 'en')).toBe('1.4 million');
  });
});
