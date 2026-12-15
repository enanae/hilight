import { describe, expect, it, vi } from 'vitest';
import { arabicAfterFuture, arabicWithMy, fallbackForms } from '../src/dictionary/fallback-forms';
import { lookupWord } from '../src/dictionary/lookup';
import { printOfForm, sectionsForPrint, vowelledPrint, vowelsAgree, vowelSource } from '../src/dictionary/arabic-vowels';
import { entryFrom, type Section } from '../src/dictionary/wiktionary';
import { sectionsFromPageHtml } from '../src/dictionary/wiktionary-page';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

describe('reading an Arabic word by its printed vowels (first-page check, 8 Dec 2026)', () => {
  it('goes by the vowels only for an Arabic word printed with them', () => {
    expect(vowelledPrint('ar', 'أَنَّكِ')).toBe('أَنَّكِ');
    expect(vowelledPrint('ar', 'أنك')).toBeNull();
    expect(vowelledPrint('fa', 'أَنَّكِ')).toBeNull();
    expect(vowelledPrint('ar', undefined)).toBeNull();
    expect(vowelSource('wiktionary:6', 'أَنَّكِ')).toBe('wiktionary:6#أَنَّكِ');
    expect(vowelSource('wiktionary:6', null)).toBe('wiktionary:6');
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

  it('reads a page in order when an element left open nests the rest of it', () => {
    // تمساح's etymology tree leaves a div open: the browser puts the Noun heading and its list one level down.
    const html = [
      '<div class="mw-parser-output"><div id="toc"><h2>Contents</h2><ol><li>Arabic</li></ol></div>',
      '<div class="mw-heading mw-heading2"><h2>Arabic</h2></div><div class="etytree"><ul><li>tree</li></ul><div>',
      '<div class="mw-heading mw-heading3"><h3>Noun</h3></div>',
      '<p><strong class="Arab headword" lang="ar">تِمْسَاح</strong></p><ol><li>crocodile<ol><li>a quotation</li></ol></li></ol>',
      '<table><tr><td><ol><li>not a definition</li></ol></td></tr></table></div>',
    ].join('');
    const sections = sectionsFromPageHtml({ parse: { text: { '*': html } } });
    expect(sections.map((s) => [s.partOfSpeech, s.headword, s.definitions.length])).toEqual([['Noun', 'تِمْسَاح', 1]]);
    expect(sections[0]!.definitions[0]).not.toContain('quotation');
    expect(sectionsForPrint(sections, 'تِمْسَاحٌ')).toHaveLength(1);
  });

  it('falls back to the whole page when no line has the printed vowels and no other form has an entry', async () => {
    // أحب lists أَحَبَّ "he loved" but not أُحِبُّ "I love", the same letters: the verb is better than nothing.
    const html =
      '<div class="mw-parser-output"><h2>Arabic</h2><h4>Verb</h4><p><strong class="Arab headword" lang="ar">أَحَبَّ</strong></p><ol><li>to love, to like</li></ol></div>';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const page = url.searchParams.get('page');
        if (page === 'أحب' && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
        if (page === 'أحب' && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (page) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const result = await lookupWord('ar', 'أحب', { printed: 'أُحِبُّ' });
    vi.unstubAllGlobals();
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['to love, to like']);
    // Only a word with nothing joined to it: the others go on to their other forms (بِ + طَرِيق "by way of").
    expect(fallbackForms('ar', 'أحب')).toEqual([]);
    expect(fallbackForms('ar', 'أنظر')).toEqual([]);
    for (const joined of ['بطريق', 'لهم', 'علي', 'تمكننا', 'تعطينا']) expect(fallbackForms('ar', joined).length, joined).toBeGreaterThan(0);
  });

  it('reads a doubled last letter as part of the word, and the last vowel only after the future\'s sa', () => {
    expect(vowelsAgree('أُمِّي', 'أُمِّيّ')).toBe(false); // "my mother" is not "maternal"
    expect(vowelsAgree('مِنّ', 'مِنْ')).toBe(true); // a doubled letter printed before a pronoun
    expect(vowelsAgree('أَقْرَأُ', 'أَقْرَأَ')).toBe(true);
    expect(vowelsAgree('أَقْرَأُ', 'أَقْرَأَ', { strictEnd: true })).toBe(false);
    expect(vowelsAgree('أَقْرَأُ', 'أَقْرَأُ', { strictEnd: true })).toBe(true);
  });

  it('gives a shorter form the print\'s own vowels', () => {
    expect(printOfForm('وَجَدَّتِي', 'جدة')).toBe('جَدَّة');
    expect(printOfForm('أُمِّي', 'أم')).toBe('أُمِّ');
    expect(printOfForm('سَأَقْرَأُ', 'أقرأ')).toBe('أَقْرَأُ');
    expect(printOfForm('عَلَيَّ', 'على')).toBe('عَلَىَّ');
    expect(printOfForm('بِهَا', 'ب')).toBeNull();
  });

  it('knows a form taken from after the future\'s sa or before "my"', () => {
    expect(arabicAfterFuture('سَأَقْرَأُ', 'أقرأ')).toBe(true);
    expect(arabicAfterFuture('وَسَتَدْفَعِينَ', 'تدفعين')).toBe(true);
    expect(arabicAfterFuture('سَمَكَةٌ', 'مكة')).toBe(false);
    expect(arabicWithMy('أُمِّي', 'أم')).toBe(true);
    expect(arabicWithMy('وَجَدَّتِي', 'جدة')).toBe(true);
    expect(arabicWithMy('لِنَفْسِي', 'نفس')).toBe(true);
    expect(arabicWithMy('كَتَبَهُ', 'كتب')).toBe(false);
  });

  it('leaves out a page\'s verbs for a word with "my", and keeps only the vowels after the future\'s sa', () => {
    const verb: Section = { partOfSpeech: 'Verb', definitions: ['to be new'], headword: 'جَدَّ' };
    const noun: Section = { partOfSpeech: 'Noun', definitions: ['grandfather'], headword: 'جَدّ' };
    expect(sectionsForPrint([verb, noun], 'جَدِّ').map((s) => s.partOfSpeech)).toEqual(['Verb', 'Noun']);
    expect(sectionsForPrint([verb, noun], 'جَدِّ', { noVerbs: true }).map((s) => s.partOfSpeech)).toEqual(['Noun']);
    const past: Section = { partOfSpeech: 'Verb', definitions: ['to make someone read'], headword: 'أَقْرَأَ' };
    expect(sectionsForPrint([past], 'أَقْرَأُ', { strictEnd: true })).toEqual([]);
  });
});
