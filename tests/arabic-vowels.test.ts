import { describe, expect, it, vi } from 'vitest';
import { sectionsForPrint, vowelledPrint, vowelsAgree, vowelSource } from '../src/dictionary/arabic-vowels';
import { entryFrom, type Section } from '../src/dictionary/wiktionary';
import { sectionsFromPageHtml } from '../src/dictionary/wiktionary-page';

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

  it('reads each part of speech\'s headword from the page', () => {
    const html = [
      '<div class="mw-parser-output"><h3>Etymology 1</h3><h4>Verb</h4>',
      '<p><strong class="Arab headword" lang="ar">شَعَرَ</strong> (šaʕara)</p><ol><li>to know</li></ol>',
      '<h3>Etymology 2</h3><h4>Noun</h4>',
      '<p><strong class="Arab headword" lang="ar">شَعْر</strong> (šaʕr)</p><ol><li>hair</li></ol>',
      '<h4>Noun</h4><p><strong class="Arab headword" lang="ar">شِعْر</strong></p><ol><li>poetry</li></ol></div>',
    ].join('');
    const sections = sectionsFromPageHtml({ parse: { text: { '*': html } } });
    expect(sections.map((s) => [s.partOfSpeech, s.headword, s.definitions])).toEqual([
      ['Verb', 'شَعَرَ', ['to know']],
      ['Noun', 'شَعْر', ['hair']],
      ['Noun', 'شِعْر', ['poetry']],
    ]);
  });

  it('keeps the parts of speech whose headword has the printed vowels, while one has them', () => {
    const shaar: Section[] = [
      { partOfSpeech: 'Verb', headword: 'شَعَرَ', definitions: ['to know'] },
      { partOfSpeech: 'Noun', headword: 'شَعْر', definitions: ['hair'] },
      { partOfSpeech: 'Noun', headword: 'شِعْر', definitions: ['poetry'] },
    ];
    expect(sectionsForPrint(shaar, 'شَعْرِ').map((s) => s.definitions[0])).toEqual(['hair']);
    const baada: Section[] = [
      { partOfSpeech: 'Verb', headword: 'بَعُدَ', definitions: ['to be distant'] },
      { partOfSpeech: 'Noun', headword: 'بُعْد', definitions: ['distance'] },
      { partOfSpeech: 'Preposition', headword: 'بَعْدَ', definitions: ['after'] },
    ];
    expect(sectionsForPrint(baada, 'بَعْدَ').map((s) => s.definitions[0])).toEqual(['after']);
    // A form no headword or form-of line names is not on the page: the lookup goes on to its other forms.
    const mini: Section[] = [
      { partOfSpeech: 'Noun', headword: 'مَنِيّ', definitions: ['semen'] },
      { partOfSpeech: 'Verb', headword: 'مَنَى', definitions: ['to put to the test'] },
    ];
    expect(sectionsForPrint(mini, 'مِنِّي')).toEqual([]);
    // A superscript alef is the fatha a print writes.
    expect(vowelsAgree('لَكِنَّ', 'لٰكِنَّ')).toBe(true);
  });

  it('keeps the forms a page\'s nested lists name, for the page read whole', () => {
    const html = [
      '<div class="mw-parser-output"><h3>Verb</h3><p><strong class="Arab headword" lang="ar">أنك</strong></p>',
      '<ol><li><span class="form-of-definition">inflection of <a href="/wiki/ناك">نَاكَ</a></span>:',
      '<ol><li><a class="mw-selflink-fragment">أَنِكْ</a>: jussive</li><li><a class="mw-selflink-fragment">أُنَكْ</a>: passive</li></ol></li></ol></div>',
    ].join('');
    const sections = sectionsFromPageHtml({ parse: { text: { '*': html } } });
    expect(sections[0]!.definitions[0]).not.toContain('jussive');
    expect(sectionsForPrint(sections, 'أَنَّكِ')).toEqual([]);
    expect(sectionsForPrint(sections, 'أَنِكْ')).toHaveLength(1);
  });
});
