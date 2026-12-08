import { describe, expect, it, vi } from 'vitest';
import { sectionsForPrint, vowelledPrint, vowelsAgree, vowelSource } from '../src/dictionary/arabic-vowels';
import { entryFrom, type Section } from '../src/dictionary/wiktionary';

describe('reading an Arabic word by its printed vowels (first-page check, 8 Dec 2026)', () => {
  it('goes by the vowels only for an Arabic word printed with them', () => {
    expect(vowelledPrint('ar', 'أَنَّكِ')).toBe('أَنَّكِ');
    expect(vowelledPrint('ar', 'أنك')).toBeNull();
    expect(vowelledPrint('fa', 'أَنَّكِ')).toBeNull();
    expect(vowelledPrint('ar', undefined)).toBeNull();
    expect(vowelSource('wiktionary:4', 'أَنَّكِ')).toBe('wiktionary:4#أَنَّكِ');
    expect(vowelSource('wiktionary:4', null)).toBe('wiktionary:4');
  });

  it('tells forms written with the same letters apart by their vowels and doubled letters', () => {
    expect(vowelsAgree('أَنَّكِ', 'أَنِكْ')).toBe(false);
    expect(vowelsAgree('أَنَّكِ', 'أُنَكْ')).toBe(false);
    expect(vowelsAgree('يُرِيدُ', 'يُرِيدَ')).toBe(true); // only the case ending differs
    expect(vowelsAgree('بَدَأَتْ', 'بَدَأْتُ')).toBe(false);
    expect(vowelsAgree('بَدَأَتْ', 'بَدَأَتْ')).toBe(true);
    expect(vowelsAgree('يريد', 'يُرِيدُ')).toBe(true); // unmarked letters agree with anything
    expect(vowelsAgree('كِتَاب', 'يُرِيدُ')).toBe(true); // other letters are not judged
  });

  it('leaves out the lines of a page that are about another word', async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    // The live answer for أنك: two forms of a vulgar verb, neither of them أَنَّكِ "that you".
    const anaka = JSON.parse(readFileSync('tests/fixtures/wiktionary-ar-anak.json', 'utf8')) as { ar: { partOfSpeech: string; definitions: { definition: string }[] }[] };
    const sections: Section[] = anaka.ar.map((s) => ({ partOfSpeech: s.partOfSpeech, definitions: s.definitions.map((d) => d.definition) }));
    expect(sectionsForPrint(sections, 'أَنَّكِ')).toEqual([]);
    const jussive = sectionsForPrint(sections, 'أَنِكْ');
    expect(jussive).toHaveLength(1);
    expect(entryFrom(jussive, 'أنك', () => false, 'ar')?.lemma).toBe('ناك');
  });
});
