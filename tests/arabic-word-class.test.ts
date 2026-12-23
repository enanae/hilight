// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { arabicClassBySpelling, classFirst } from '../src/dictionary/arabic-word-class';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { useUsualSenses, withUsualSenses } from '../src/dictionary/usual-senses';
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

  it('says nothing about the dictionary form, a plural, or letters that are the word\'s own', () => {
    expect(arabicClassBySpelling('وضع', 'وضع')).toBeNull();
    expect(arabicClassBySpelling('أعمال', 'عمل')).toBeNull();
    expect(arabicClassBySpelling('تطورات', 'تطور')).toBeNull();
    expect(arabicClassBySpelling('التقطها', 'التقط')).toBeNull();
    expect(arabicClassBySpelling('سياسات', 'سياسة')).toBeNull();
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
