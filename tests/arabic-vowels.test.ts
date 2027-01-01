import { describe, expect, it, vi } from 'vitest';
import { arabicAfterFuture, arabicWithMy, fallbackForms } from '../src/dictionary/fallback-forms';
import { lookupWord } from '../src/dictionary/lookup';
import { setFormTable } from '../src/forms/registry';
import { presentAfter, printOfForm, sectionsForPrint, vowelledPrint, vowelsAgree, vowelSource } from '../src/dictionary/arabic-vowels';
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

  it('reads an Arabic page in one request, and only once, when no line has the printed vowels (18 Dec 2026)', async () => {
    const html =
      '<div class="mw-parser-output"><div class="mw-heading mw-heading2"><h2 id="Arabic">Arabic</h2></div><h4>Verb</h4><p><strong class="Arab headword" lang="ar">أَنْظَرَ</strong></p><ol><li>to grant a delay</li></ol></div>';
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const page = url.searchParams.get('page');
        asked.push(`${page ?? decodeURIComponent(url.pathname.split('/').pop()!)} ${url.searchParams.get('prop') ?? 'rest'}`);
        if (page === 'أنظر' && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (page) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const result = await lookupWord('ar', 'أنظر', { printed: 'أَنْظُرُ' });
    vi.unstubAllGlobals();
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['to grant a delay']);
    // Its first section, Arabic's, without the list of sections first; not read again whole.
    expect(asked.filter((a) => a.startsWith('أنظر'))).toEqual(['أنظر text']);
  });

  it('reads the list of sections when the first section is another language\'s', async () => {
    const persian = '<div class="mw-parser-output"><h2 id="Persian">Persian</h2><h4>Noun</h4><ol><li>Persian sense</li></ol></div>';
    const arabic = '<div class="mw-parser-output"><h2 id="Arabic">Arabic</h2><h4>Noun</h4><ol><li>Arabic sense</li></ol></div>';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const p = url.searchParams;
        if (p.get('page') === 'کتاب' && p.get('prop') === 'sections')
          return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Persian', level: '2', toclevel: 1 }, { index: '2', line: 'Arabic', level: '2', toclevel: 1 }] } }));
        if (p.get('page') === 'کتاب' && p.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': p.get('section') === '1' ? persian : arabic } } }));
        if (p.get('page')) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const result = await lookupWord('ar', 'کتاب', { printed: 'کِتَاب' });
    vi.unstubAllGlobals();
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['Arabic sense']);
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
    expect(sectionsForPrint([verb, noun], 'جَدَّ').map((s) => s.partOfSpeech)).toEqual(['Verb', 'Noun']);
    expect(sectionsForPrint([verb, noun], 'جَدَّ', { noVerbs: true }).map((s) => s.partOfSpeech)).toEqual(['Noun']);
    const past: Section = { partOfSpeech: 'Verb', definitions: ['to make someone read'], headword: 'أَقْرَأَ' };
    expect(sectionsForPrint([past], 'أَقْرَأُ', { strictEnd: true })).toEqual([]);
  });

  it('reads "verbal noun of (a verb)" by its own headword, not by the verb it names (24 Dec 2026)', () => {
    const line = '<span class="form-of-definition">verbal noun of <span class="form-of-definition-link"><i class="mention"><a class="mw-selflink-fragment" href="#Arabic">جَدَّ</a></i></span></span>';
    const earnestness: Section = { partOfSpeech: 'Noun', definitions: [line, 'seriousness'], headword: 'جِدّ' };
    const grandfather: Section = { partOfSpeech: 'Noun', definitions: ['grandfather'], headword: 'جَدّ' };
    expect(sectionsForPrint([earnestness, grandfather], 'جَدِّ', { noVerbs: true }).flatMap((s) => s.definitions)).toEqual(['grandfather']);
    // تَجْر "trade" under تَجَرَ stays out too: with it, تَجْرِي "it runs" was read as "my trade".
    const trade: Section = { partOfSpeech: 'Noun', definitions: ['<span class="form-of-definition">verbal noun of <span class="form-of-definition-link"><i class="mention"><a class="mw-selflink-fragment" href="#Arabic">تَجَرَ</a></i></span></span>'], headword: 'تَجْر' };
    expect(sectionsForPrint([trade], 'تَجْرِ', { noVerbs: true })).toEqual([]);
  });

  it('reads a verb after an, lan, lam or sawfa as a present, not the past written the same (Ane, 18 Dec 2026)', () => {
    expect(presentAfter('ar', 'أُحِبُّ أَنْ ')).toBe(true);
    expect(presentAfter('ar', 'لَمْ ')).toBe(true);
    expect(presentAfter('ar', 'وَلَنْ ')).toBe(true);
    expect(presentAfter('ar', 'سَوْفَ ')).toBe(true);
    expect(presentAfter('ar', 'أَنْ، ')).toBe(false);
    expect(presentAfter('ar', 'قَالَ ')).toBe(false);
    expect(presentAfter('ar', 'أَنْ')).toBe(false);
    expect(presentAfter('nb', 'أَنْ ')).toBe(false);
    expect(presentAfter('ar', 'قَالَتْ أَنَّ ')).toBe(false); // أَنَّ "that", before a noun
    expect(presentAfter('ar', 'وَبَعْدَ أَنْ ')).toBe(false); // بَعْدَ أَنْ فَتَحَتْ "after she opened"
    expect(presentAfter('ar', 'قَبْلَ أَنْ ')).toBe(true);
    expect(presentAfter('ar', 'سَبَقَ أَنْ ')).toBe(false); // سَبَقَ أَنْ أَعْلَنَ "had already announced"
    // لَا زَالَ "is still" keeps its past after لا.
    const still: Section = { partOfSpeech: 'Verb', definitions: ['to cease'], headword: 'زَالَ' };
    expect(sectionsForPrint([still], 'زَالَ', { present: true })).toHaveLength(1);
    // The page أقرأ: the verb أَقْرَأَ "to make someone read", and the forms of قَرَأَ "to read" written so.
    const causative: Section = { partOfSpeech: 'Verb', definitions: ['to cause one to read or study'], headword: 'أَقْرَأَ' };
    const formOf: Section = {
      partOfSpeech: 'Verb',
      definitions: ['<span class="form-of-definition">first-person singular non-past active subjunctive of <a href="/wiki/قرأ">قَرَأَ</a> (<i class="Arab" lang="ar"><a class="mw-selflink selflink">أَقْرَأَ</a></i>)</span>'],
      headword: 'أَقْرَأَ',
    };
    const after = sectionsForPrint([causative, formOf], 'أَقْرَأَ', { present: true });
    expect(after.flatMap((s) => s.definitions)).toEqual(formOf.definitions);
    // Without the word before, the print agrees with both.
    expect(sectionsForPrint([causative, formOf], 'أَقْرَأَ').flatMap((s) => s.definitions)).toHaveLength(2);
    // A print ending in -u or with no vowel is not the past, which ends in -a: أَقْرَأُ is "I read".
    expect(sectionsForPrint([causative], 'أَقْرَأُ')).toEqual([]);
    expect(sectionsForPrint([causative], 'أَقْرَأْ')).toEqual([]);
    expect(sectionsForPrint([causative], 'أقرأ')).toHaveLength(1);
    // A noun keeps any case ending.
    const noun: Section = { partOfSpeech: 'Noun', definitions: ['house'], headword: 'بَيْت' };
    expect(sectionsForPrint([noun], 'بَيْتُ', { present: true })).toHaveLength(1);
  });

  it('shows "I read" for أَقْرَأَ after أَنْ, and "make someone read" without it, in the lookup itself', async () => {
    const html = [
      '<div class="mw-parser-output"><h2>Arabic</h2>',
      '<h4>Verb</h4><p><strong class="Arab headword" lang="ar">أَقْرَأَ</strong></p><ol><li>to cause one to read or study</li></ol>',
      '<h4>Verb</h4><p><strong class="Arab headword" lang="ar">أَقْرَأَ</strong></p><ol><li>first-person singular non-past active subjunctive of <a href="/wiki/قرأ">قَرَأَ</a> (<a class="mw-selflink selflink">أَقْرَأَ</a>)</li></ol>',
      '</div>',
    ].join('');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const page = url.searchParams.get('page');
        if (page === 'أقرأ' && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
        if (page === 'أقرأ' && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (page) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const afterAn = await lookupWord('ar', 'أقرأ', { printed: 'أَقْرَأَ', before: 'أُحِبُّ أَنْ ' });
    const alone = await lookupWord('ar', 'أقرأ', { printed: 'أَقْرَأَ', before: 'قَالَ ' });
    vi.unstubAllGlobals();
    const texts = (r: typeof afterAn) => (r.ok ? r.entry.definitions.map((d) => d.text).join(' | ') : '');
    expect(texts(afterAn)).not.toContain('to cause one to read');
    expect(texts(afterAn)).toContain('first-person singular');
    expect(texts(alone)).toContain('to cause one to read');
    expect(vowelSource('wiktionary', 'أَقْرَأَ', true)).not.toBe(vowelSource('wiktionary', 'أَقْرَأَ'));
  });

  it('goes to the table of forms after أَنْ when the page lists only the past written the same', async () => {
    const page = (headword: string, text: string) =>
      `<div class="mw-parser-output"><h2>Arabic</h2><h4>Verb</h4><p><strong class="Arab headword" lang="ar">${headword}</strong></p><ol><li>${text}</li></ol></div>`;
    const pages: Record<string, string> = { أكتب: page('أَكْتَبَ', 'to make someone write'), كتب: page('كَتَبَ', 'to write') };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const name = url.searchParams.get('page') ?? decodeURIComponent(url.pathname.split('/').pop() ?? '');
        const html = pages[name];
        if (html && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
        if (html && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (url.searchParams.get('page')) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    setFormTable('ar', { size: { pairs: 1, lemmas: 2 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (key === 'أكتب' ? ['أكتب', 'كتب'] : null) });
    const result = await lookupWord('ar', 'أكتب', { printed: 'أَكْتُبَ', before: 'لَنْ ' });
    setFormTable('ar', null);
    vi.unstubAllGlobals();
    const all = result.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].map((d) => d.text).join(' | ') : String(!result.ok && result.reason);
    expect(all).not.toContain('to make someone write');
    expect(all).toContain('to write');
  });

  // The tables of forms are read once a run, so the tests below share them.
  const tables = [
    '#hilight-paradigms 1 ar',
    '@verb past.3ms pres.1s pres.2ms past.3mp impv.2fs',
    'قرأ\tverb\t0قَرَأَ 0أَقْرَأُ 0تَقْرَأُ',
    'أقرأ\tverb\t0أَقْرَأَ 0أُقْرِئُ 0تُقْرِئُ',
    'مكن\tverb\t0مَكُنَ 0أَمْكُنُ 0تَمْكُنُ',
    'مَكَّنَ\tverb\t0مَكَّنَ 0أُمَكِّنُ 0تُمَكِّنُ',
    'ذهب\tverb\t0ذَهَبَ 0أَذْهَبُ 0تَذْهَبُ 0ذَهَبُوا 0اِذْهَبِي',
    'أم\tverb\t0أَمَّ 0أَؤُمُّ 0تَؤُمُّ 0أَمُّوا 0أُمِّي',
    '',
  ].join('\n');

  it('finds the verb whose table has the print, vowels and all, when no page line does (Ane, 18 Dec 2026)', async () => {
    // The downloaded dictionary knows أقرأ only as أَقْرَأَ "to make someone read"; the tables list أَقْرَأُ "I read" under قَرَأَ.
    const page = (headword: string, text: string) =>
      `<div class="mw-parser-output"><h2>Arabic</h2><h4>Verb</h4><p><strong class="Arab headword" lang="ar">${headword}</strong></p><ol><li>${text}</li></ol></div>`;
    const pages: Record<string, string> = { أقرأ: page('أَقْرَأَ', 'to make someone read'), قرأ: page('قَرَأَ', 'to read') };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('paradigms.ar.txt.gz')) return new Response(tables);
        const url = new URL(String(input));
        const name = url.searchParams.get('page') ?? decodeURIComponent(url.pathname.split('/').pop() ?? '');
        const html = pages[name];
        if (html && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
        if (html && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (url.searchParams.get('page')) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const result = await lookupWord('ar', 'سأقرأ', { printed: 'سَأَقْرَأُ', before: 'لِمَنْ ' });
    // Printed with no last vowel, as in Ane's story: after سَ it is still no past.
    const bareEnd = await lookupWord('ar', 'سأقرأ', { printed: 'سَأقْرَأ', before: 'لِمَنْ ' });
    vi.unstubAllGlobals();
    expect(bareEnd.ok && bareEnd.entry.lemma).toBe('قرأ');
    const all = result.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].map((d) => d.text).join(' | ') : String(!result.ok && result.reason);
    expect(all).not.toContain('to make someone read');
    expect(all).toContain('to read');
    expect(result.ok && result.entry.lemma).toBe('قرأ');
  });

  it('reads a verb\'s form as the verb, not as a noun with an ending, and "my mother" as the noun (Arabic starter book, 27 Dec 2026)', async () => {
    const page = (sections: [kind: string, headword: string, text: string][]) =>
      `<div class="mw-parser-output"><h2>Arabic</h2>${sections.map(([kind, headword, text]) => `<h4>${kind}</h4><p><strong class="Arab headword" lang="ar">${headword}</strong></p><ol><li>${text}</li></ol>`).join('')}</div>`;
    const pages: Record<string, string> = {
      ذهب: page([['Noun', 'ذَهَب', 'gold'], ['Verb', 'ذَهَبَ', 'to go']]),
      أم: page([['Noun', 'أُمّ', 'mother'], ['Verb', 'أَمَّ', 'to go to see']]),
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('paradigms.ar.txt.gz')) return new Response(tables);
        const url = new URL(String(input));
        const html = pages[url.searchParams.get('page') ?? decodeURIComponent(url.pathname.split('/').pop() ?? '')];
        if (html && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
        if (html && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (url.searchParams.get('page')) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const went = await lookupWord('ar', 'ذهبوا', { printed: 'ذَهَبُوا' });
    const myMother = await lookupWord('ar', 'أمي', { printed: 'أُمِّي' });
    vi.unstubAllGlobals();
    const texts = (r: typeof went) => (r.ok ? [...r.entry.definitions, ...(r.entry.lemmaDefinitions ?? [])].map((d) => d.text).join(' | ') : '');
    expect(texts(went)).toContain('to go');
    expect(texts(went).indexOf('gold') === -1 || texts(went).indexOf('to go') < texts(went).indexOf('gold'), texts(went)).toBe(true);
    expect(texts(myMother)).toContain('mother');
    expect(texts(myMother)).not.toContain('to go to see');
  });

  it('of two verbs spelled alike, gives the definitions of the one whose table has the print (Arabic starter check)', async () => {
    const page = `<div class="mw-parser-output"><h2>Arabic</h2><h3>Etymology 1</h3><h4>Verb</h4><p><strong class="Arab headword" lang="ar">مَكُنَ</strong></p><ol><li>to be strong</li></ol><h3>Etymology 2</h3><h4>Verb</h4><p><strong class="Arab headword" lang="ar">مَكَّنَ</strong></p><ol><li>to enable</li></ol></div>`;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('paradigms.ar.txt.gz')) return new Response(tables);
        const url = new URL(String(input));
        const name = url.searchParams.get('page') ?? decodeURIComponent(url.pathname.split('/').pop() ?? '');
        const html = name === 'مكن' ? page : undefined;
        if (html && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
        if (html && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
        if (url.searchParams.get('page')) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
        return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
      }),
    );
    const result = await lookupWord('ar', 'تمكن', { printed: 'تُمَكِّنُ' });
    vi.unstubAllGlobals();
    const all = result.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].map((d) => d.text).join(' | ') : String(!result.ok && result.reason);
    expect(result.ok && result.entry.lemma).toBe('مكن');
    expect(all).toContain('to enable');
    expect(all).not.toContain('to be strong');
  });
});
