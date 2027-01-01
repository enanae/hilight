// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { arabicClassBySpelling, classFirst } from '../src/dictionary/arabic-word-class';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { useUsualSenses, withUsualSenses } from '../src/dictionary/usual-senses';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import type { Definition, DictionaryEntry } from '../src/types';

const verb = (text: string): Definition => ({ partOfSpeech: 'Verb', text });
const noun = (text: string): Definition => ({ partOfSpeech: 'Noun', text });

describe('what an unvowelled Arabic spelling says about the kind of word', () => {
  it('a word with the article is no verb', () => {
    for (const word of ['الطلب', 'والطلب', 'بالطلب', 'للطلب']) expect(arabicClassBySpelling(word, 'طلب'), word).toBe('noun');
  });

  it('a verb\'s own beginning or ending makes it a verb', () => {
    for (const word of ['يضع', 'تضع', 'سيضع', 'ونضع', 'وضعت', 'وضعوا']) expect(arabicClassBySpelling(word, 'وضع'), word).toBe('verb');
  });

  it('"I", a command and "me" are written onto a verb (26 Dec 2026)', () => {
    for (const [word, dictionaryForm] of [['أشرح', 'شرح'], ['سأشرح', 'شرح'], ['أضع', 'وضع'], ['أدور', 'دار'], ['احجز', 'حجز'], ['خبرني', 'خبر'], ['وصلتني', 'وصل']] as const) {
      expect(arabicClassBySpelling(word, dictionaryForm), word).toBe('verb');
    }
    expect(arabicClassBySpelling('أشهر', 'شهر')).toBeNull();
  });

  it('says nothing about the dictionary form, a plural, or letters that are the word\'s own', () => {
    expect(arabicClassBySpelling('وضع', 'وضع')).toBeNull();
    expect(arabicClassBySpelling('أعمال', 'عمل')).toBeNull();
    expect(arabicClassBySpelling('تطورات', 'تطور')).toBeNull();
    expect(arabicClassBySpelling('التقطها', 'التقط')).toBeNull();
    expect(arabicClassBySpelling('سياسات', 'سياسة')).toBeNull();
  });

  it('a present\'s letter before a verb that begins with one itself makes it a verb', () => {
    for (const word of ['تتعامل', 'يتعامل', 'وتتعامل', 'ستتعامل']) expect(arabicClassBySpelling(word, 'تعامل'), word).toBe('verb');
    expect(arabicClassBySpelling('تعاملات', 'تعامل')).toBeNull();
  });

  it('puts that kind\'s definitions first, but not a line that only names the verb', () => {
    const definitions = [verb('to speak'), noun('verbal noun of تَحَدَّثَ (form V)'), noun('talk')];
    expect(classFirst(definitions, 'noun').map((d) => d.text)).toEqual(['talk', 'to speak', 'verbal noun of تَحَدَّثَ (form V)']);
    expect(classFirst(definitions, null)).toBe(definitions);
    expect(classFirst([verb('to put'), noun('situation')], 'verb').map((d) => d.text)).toEqual(['to put', 'situation']);
  });
});

describe('an Arabic word\'s usual sense', () => {
  const entry = (word: string, definitions: Definition[], more: Partial<DictionaryEntry> = {}): DictionaryEntry => ({ word, phonetic: '', definitions, ...more });
  const senses = [verb('to put'), noun('putting'), noun('situation')];

  it('is of the kind of word the spelling shows', () => {
    useUsualSenses('ar', 'وضع\tsituation\nالقدم\tfoot\nقدم\tpresent\n');
    expect(withUsualSenses('ar', 'الوضع', entry('وضع', senses)).definitions[0]?.text).toBe('situation');
    const puts = entry('تضع', [], { lemma: 'وضع', lemmaDefinitions: senses });
    expect(withUsualSenses('ar', 'تضع', puts).lemmaDefinitions?.[0]?.text).toBe('to put');
  });

  it('is the spelling\'s own before its dictionary word\'s', () => {
    const given = entry('قدم', [verb('to precede'), verb('to present'), noun('step'), noun('foot')]);
    expect(withUsualSenses('ar', 'القدم', given).definitions[0]?.text).toBe('foot');
    expect(withUsualSenses('ar', 'قدم', given).definitions[0]?.text).toBe('to present');
  });

  it('leaves other languages as they were', () => {
    useUsualSenses('da', 'x\ty\n');
    const given = entry('alt', [verb('to put'), noun('all')]);
    expect(withUsualSenses('da', 'alalt', given)).toBe(given);
  });
});

describe('shorter forms of an Arabic word', () => {
  it.each([
    ['للغة', 'لغة'],
    ['توترات', 'توتر'],
    ['زملائي', 'زملاء'],
    ['بدأوا', 'بدأ'],
  ])('%s is looked for as %s', (word, form) => {
    expect(fallbackForms('ar', word).slice(0, 8)).toContain(form);
  });
});

describe('HiLight\'s own words for an Arabic word\'s senses and the kind of word (24 Dec 2026)', () => {
  const entry = (word: string, lemma: string): DictionaryEntry => ({
    word, language: 'ar', definitions: [{ ...verb(`form of ${lemma}`), formOf: true, lemma }], lemma,
    lemmaDefinitions: [verb('to mention'), noun('penis')], source: 'test',
  } as unknown as DictionaryEntry);
  const shown = (word: string, lemma: string) => withUsualSenses('ar', word, entry(word, lemma)).lemmaDefinitions?.map((d) => d.text);

  it('a verb\'s spelling keeps the verb first, and a noun\'s the noun', () => {
    useUsualSenses('ar', 'ذكر\tNoun\tmale');
    expect(shown('ذكرت', 'ذكر')).toEqual(['to mention', 'male', 'penis']);
    expect(shown('الذكر', 'ذكر')?.[0]).toBe('male');
  });

  it('own words for exactly this spelling stay first', () => {
    useUsualSenses('ar', 'تذكر\tNoun\tremembering');
    expect(shown('تذكر', 'ذكر')?.[0]).toBe('remembering');
  });

  it('a noun with the article or a written tanween has them too, where the forms name it under its verb', () => {
    useUsualSenses('ar', 'إدانة\tNoun\tcondemnation\nحصر\tVerb\tto limit');
    expect(shown('الإدانة', 'دان')?.[0]).toBe('condemnation');
    expect(shown('إدانةً', 'دان')?.[0]).toBe('condemnation');
    expect(shown('الحصر', 'حصر')?.[0]).toBe('penis');
  });

  it('a tanween spelling with senses of its own keeps them: فعلا is "indeed", not فعل "act"', () => {
    useUsualSenses('ar', 'فعل\tNoun\tact');
    const indeed: DictionaryEntry = { word: 'فعلا', language: 'ar', definitions: [{ partOfSpeech: 'Adverb', text: 'indeed' }], source: 'test' } as unknown as DictionaryEntry;
    expect(withUsualSenses('ar', 'فعلا', indeed).definitions[0]?.text).toBe('indeed');
  });
});

describe('a first و that is the word\'s own, before a joined pronoun (24 Dec 2026)', () => {
  afterEach(() => setFormTable('ar', null));
  const table = (...lines: string[]) => parseFormTable(['#hilight-forms 1 lemma-edits', ...lines, ''].join('\n'));

  it('وصوله is وصول "his arrival", not و + صوله', () => {
    setFormTable('ar', table('صال 1ول', 'وصول'));
    const forms = fallbackForms('ar', 'وصوله');
    expect(forms).toContain('وصول');
    expect(forms.indexOf('وصول')).toBeLessThan(forms.includes('صول') ? forms.indexOf('صول') : Infinity);
  });

  it('والتي stays و + التي', () => {
    setFormTable('ar', table('التي', 'والى 3ت'));
    expect(fallbackForms('ar', 'والتي')).not.toContain('والت');
  });

  it('رحلتها is رحلة "her journey", and صوتها stays صوت "her voice"', () => {
    setFormTable('ar', table('رحل 3ت', 'رحلة', 'صوة', 'صوت'));
    const journey = fallbackForms('ar', 'رحلتها');
    expect(journey.indexOf('رحلة')).toBeLessThan(journey.indexOf('رحلت'));
    const voice = fallbackForms('ar', 'صوتها');
    expect(voice.indexOf('صوت')).toBeLessThan(voice.indexOf('صوة'));
  });
});

describe("HiLight's own definition of another form of an Arabic word (27 Dec 2026)", () => {
  afterEach(() => useUsualSenses('ar', ''));

  const formOf = (word: string, lemma: string, first: Definition): DictionaryEntry => ({
    word,
    phonetic: '',
    lemma,
    definitions: [{ partOfSpeech: '', text: `form of ${lemma}`, formOf: true, lemma }],
    lemmaDefinitions: [first],
  });
  const firstOf = (word: string, entry: DictionaryEntry) => withUsualSenses('ar', word, entry).lemmaDefinitions?.[0]?.text;

  it('reaches a feminine or plural with no page of its own', () => {
    useUsualSenses('ar', 'مهمش\tAdjective\tmarginalised\nمدون\tNoun\tblogger');
    expect(firstOf('المهمشة', formOf('المهمشة', 'همش', verb('to bite')))).toBe('marginalised');
    expect(firstOf('للمدونين', formOf('للمدونين', 'دون', noun('low, base')))).toBe('blogger');
    // Another word with the same beginning keeps its own.
    expect(firstOf('المهمة', formOf('المهمة', 'هم', noun('concern')))).toBe('concern');
  });

  it('is that of the page the word was found on, before that of the verb the page names', () => {
    useUsualSenses('ar', 'تابع\tAdjective\tbelonging to\nمتابعة\tNoun\tfollowing');
    const entry: DictionaryEntry = { ...formOf('متابعة', 'تابع', verb('to follow')), definitions: [{ partOfSpeech: 'Noun', text: 'verbal noun of تَابَعَ (tābaʕa)', formOf: true, lemma: 'تابع' }] };
    expect(firstOf('بمتابعة', entry)).toBe('following');
  });
});
